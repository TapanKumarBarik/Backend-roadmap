# Gated Recurrent Units (GRU), Bidirectional Encoders, and Deep Stacked Recurrent Networks

<!-- hero: hld -->
**Track 03: Recurrent Networks & Sequence Models · Lesson 4 of 9** · Prerequisites: [Module 01: Recurrent Neural Networks & BPTT](../01-recurrent-neural-networks-and-bptt/README.md), [Module 02: LSTM Gates & Gradient Resolution](../02-lstm-gates-cell-state-and-vanishing-gradients/README.md), [Track 01: Optimization & Regularization](../../01-optimization-regularization-and-pytorch/README.md)

> [!sixty]
> 1. **The GRU merges LSTM's cell and hidden states into one vector $\mathbf{h}_t$.** A single convex update gate $\mathbf{z}_t$ interpolates between old and candidate state: $\mathbf{h}_t = (1 - \mathbf{z}_t)\odot \mathbf{h}_{t-1} + \mathbf{z}_t \odot \tilde{\mathbf{h}}_t$.
> 2. **GRUs cut parameter count and gate GEMMs by $25\%$ ($3\times$ vs $4\times$ RNN).** With only update ($\mathbf{z}_t$), reset ($\mathbf{r}_t$), and candidate ($\tilde{\mathbf{h}}_t$) projections, GRUs train faster and fit tighter edge memory budgets.
> 3. **Bidirectional RNNs double context by running forward and backward streams.** Concatenating $[\overrightarrow{\mathbf{h}}_t ; \overleftarrow{\mathbf{h}}_t] \in \mathbb{R}^{2H}$ gives offline tasks full past+future context, but is unusable for live streaming without lookahead chunking.
> 4. **Deep stacked RNNs need vertical residual connections.** Horizontal gating protects time $t$, not layer depth $l$; skip connections $\mathbf{h}_t^{(l)} = \mathbf{h}_t^{(l)} + \mathbf{h}_t^{(l-1)}$ prevent vertical vanishing gradients.
> 5. **Standard per-step dropout destroys recurrent memory.** Variational (Gal & Ghahramani) dropout locks the exact same binary mask across all $T$ time steps in a sequence.

> **Prerequisites:** [Module 01: Recurrent Neural Networks & BPTT](../01-recurrent-neural-networks-and-bptt/README.md), [Module 02: LSTM Gates & Gradient Resolution](../02-lstm-gates-cell-state-and-vanishing-gradients/README.md), [Track 01: Optimization & Regularization](../../01-optimization-regularization-and-pytorch/README.md).  
> **Estimated Reading Time:** 50-60 minutes  
> **Hands-On Time:** 30-40 minutes  
> **Compute Requirements:** CPU-only for small-sequence BiGRU tests; GPU recommended for stacked multi-layer training  
> **Target Audience:** Systems engineers, NLP researchers, and low-latency infrastructure architects designing high-throughput sequence encoders, streaming speech/NLP pipelines, and edge-device deep recurrent networks.

This module is part of [Track 03: Recurrent Networks & Sequence Models](../README.md).

## Roadmap

LSTMs solve horizontal vanishing gradients at the cost of four gates and two state vectors; production systems often need leaner gating, bidirectional context, and multi-layer depth without breaking streaming latency or recurrent memory.

After this lecture you will be able to:
- Derive the GRU update ($\mathbf{z}_t$) and reset ($\mathbf{r}_t$) gate equations and explain why $(1-\mathbf{z}_t)\odot \mathbf{h}_{t-1} + \mathbf{z}_t\odot \tilde{\mathbf{h}}_t$ acts as a coupled forget/input highway.
- Contrast Cho's serial GRU against PyTorch's parallel-GEMM GRU layout and quantify the $25\%$ parameter savings over LSTM.
- Design Bidirectional encoders ($[\overrightarrow{\mathbf{h}}_t ; \overleftarrow{\mathbf{h}}_t]$) and explain why `bidirectional=True` breaks real-time streaming inference.
- Combine vertical residual skip connections with locked Variational Dropout to train deep stacked recurrent networks stably.

> [!key]
> The GRU achieves LSTM-class gradient persistence with $25\%$ fewer parameters by coupling forget and input into one convex update gate, while deep bidirectional stacks require vertical residuals, locked variational dropout, and strict non-streaming isolation.

---

## How it works

A Bidirectional Stacked GRU processes an input `(B, T, D)` through forward and backward passes `(B, T, H)` each, concatenates them to `(B, T, 2H)` at every step, and passes that representation up through $L$ residual layers.

```text
Input X (B, T, D) ──┬──▶ Forward GRU  (t = 1 → T) ──▶ h_fwd (B, T, H) ──┐
                    │                                                   ├──▶ Concat (B, T, 2H)
                    └──▶ Backward GRU (t = T → 1) ──▶ h_bwd (B, T, H) ──┘
```

### Numerical Walkthrough: GRU Update Interpolation

Let $B = 1, H = 2$, previous state $\mathbf{h}_{t-1} = [1.0, -0.5]$, candidate $\tilde{\mathbf{h}}_t = [0.2, 0.8]$, and update gate $\mathbf{z}_t = [0.1, 0.9]$:
1. **Retention weight** $1 - \mathbf{z}_t = [0.9, 0.1]$: keeps 90% of channel 0, only 10% of channel 1.
2. **Convex interpolation** (`(1, 2)`):
   $$\mathbf{h}_t = (1 - \mathbf{z}_t) \odot \mathbf{h}_{t-1} + \mathbf{z}_t \odot \tilde{\mathbf{h}}_t$$
   - Channel 0: $0.9(1.0) + 0.1(0.2) = 0.92$ (memory preserved)
   - Channel 1: $0.1(-0.5) + 0.9(0.8) = 0.67$ (memory overwritten)
3. **Bidirectional concatenation** (if backward state at $t$ is $\overleftarrow{\mathbf{h}}_t = [-0.3, 0.4]$):
   - Output at step $t$: $[\overrightarrow{\mathbf{h}}_t ; \overleftarrow{\mathbf{h}}_t] = [0.92, 0.67, -0.30, 0.40]$ of shape `(1, 4)`.

**Predict before you slide:** Before opening the interactive lab below, predict how a gated highway's gradient survival compares to a vanilla RNN when `T = 60` and the gate is mostly open (`0.95`).

<!-- play: nn-lstm-attention-lab -->

---

## Why this matters

While the Long Short-Term Memory (LSTM) network resolved the vanishing gradient crisis, it introduced significant computational and memory complexity:
- Four distinct gate projections per step ($4 \times$ GEMMs).
- Two parallel state vectors ($\mathbf{C}_t$ and $\mathbf{h}_t$) that must be retained in GPU VRAM across all unrolled time steps for BPTT.
- Increased parameter count and memory bandwidth pressure that constrains real-time edge inference.

In 2014, Kyunghyun Cho et al. introduced the **Gated Recurrent Unit (GRU)**. The GRU synthesizes the insights of LSTM gating into a streamlined, highly optimized mathematical formulation:
1. It eliminates the separate linear cell state $\mathbf{C}_t$, maintaining a single hidden state $\mathbf{h}_t$.
2. It replaces the independent input and forget gates with a **single convex update gate ($\mathbf{z}_t$)**.
3. It achieves comparable empirical modeling capacity with **$25\%$ fewer parameters** and substantially lower memory traffic.

Simultaneously, standard recurrent models process sequences unidirectionally from past to future ($t = 1 \to T$). In offline sequence understanding tasks (Named Entity Recognition, syntactic parsing, semantic segmentation, audio classification), future context is just as informative as historical context. **Bidirectional Recurrent Neural Networks (BiRNNs)** solve this by unrolling two independent recurrence streams in parallel, concatenating their representation spaces.

**Step 1: Gating resolves the vanilla RNN limitation**

```mermaid
flowchart TD
    V["Vanilla RNN<br/>vanishing gradients"] --> L["LSTM<br/>4 gates, cell highway"]
    L --> G["GRU<br/>2 gates, fewer parameters"]
```

**Step 2: Add direction and depth**

```mermaid
flowchart TD
    G["GRU"] --> B["BiGRU<br/>forward and backward states"]
    B --> S["Stacked BiGRU<br/>hierarchy and residuals"]
```

---

## The mathematics behind it

### 1.1 The Formal GRU Equations

Let $\mathbf{x}_t \in \mathbb{R}^d$ be the input at time step $t$, and $\mathbf{h}_{t-1} \in \mathbb{R}^h$ be the previous hidden state. The GRU regulates information flow using two gates: the **Reset Gate ($\mathbf{r}_t$)** and the **Update Gate ($\mathbf{z}_t$)**.

**Step 1: Reset and update gates form a candidate**

```mermaid
flowchart TD
    X["[h_{t-1}, x_t]"] --> R["r_t = sigmoid(W_r x_t + U_r h_{t-1} + b_r)"]
    X --> Z["z_t = sigmoid(W_z x_t + U_z h_{t-1} + b_z)"]
    R --> C["h_tilde = tanh(W_h x_t + U_h(r_t * h_{t-1}) + b_h)"]
```

**Step 2: Interpolate old and candidate states**

```mermaid
flowchart TD
    H["h_{t-1}"] --> O["h_t = (1-z_t) * h_{t-1} + z_t * h_tilde"]
    Z["Update gate z_t"] --> O
    C["Candidate h_tilde"] --> O
```

#### 1. The Reset Gate ($\mathbf{r}_t \in (0, 1)^h$)
Determines how much of the historical hidden state $\mathbf{h}_{t-1}$ is presented to the candidate state calculation:

$$\mathbf{r}_t = \sigma(\mathbf{W}_r \mathbf{x}_t + \mathbf{U}_r \mathbf{h}_{t-1} + \mathbf{b}_r)$$

- If $\mathbf{r}_t \to \mathbf{0}$, the network acts as if it is reading the first symbol of an input sequence, forgetting previously accumulated state.
- If $\mathbf{r}_t \to \mathbf{1}$, the full historical state is accessible for proposing candidate representations.

#### 2. The Update Gate ($\mathbf{z}_t \in (0, 1)^h$)
Acts as both the forget gate and input gate simultaneously through affine convex interpolation:

$$\mathbf{z}_t = \sigma(\mathbf{W}_z \mathbf{x}_t + \mathbf{U}_z \mathbf{h}_{t-1} + \mathbf{b}_z)$$

#### 3. The Candidate Hidden State ($\tilde{\mathbf{h}}_t \in (-1, 1)^h$)
Synthesizes the current input with the reset-filtered historical state:

$$\tilde{\mathbf{h}}_t = \tanh(\mathbf{W}_h \mathbf{x}_t + \mathbf{U}_h (\mathbf{r}_t \odot \mathbf{h}_{t-1}) + \mathbf{b}_h)$$

#### 4. The Hidden State Update ($\mathbf{h}_t \in \mathbb{R}^h$)
Combines the old state and new candidate state via an **exact element-wise convex combination**:

$$\mathbf{h}_t = (1 - \mathbf{z}_t) \odot \mathbf{h}_{t-1} + \mathbf{z}_t \odot \tilde{\mathbf{h}}_t$$

*(Note on PyTorch convention: In PyTorch's native C++/CUDA implementation, the formula is algebraically mirrored as $\mathbf{h}_t = (1 - \mathbf{z}_t) \odot \tilde{\mathbf{h}}_t + \mathbf{z}_t \odot \mathbf{h}_{t-1}$. In both conventions, $\mathbf{z}_t$ balances retention versus innovation).*

---

### 1.2 Mathematical Proof: The GRU Gradient Highway

Differentiating $\mathbf{h}_t$ with respect to $\mathbf{h}_{t-1}$:

$$\frac{\partial \mathbf{h}_t}{\partial \mathbf{h}_{t-1}} = \text{diag}(1 - \mathbf{z}_t) + \mathbf{z}_t \odot \frac{\partial \tilde{\mathbf{h}}_t}{\partial \mathbf{h}_{t-1}} + (\tilde{\mathbf{h}}_t - \mathbf{h}_{t-1}) \otimes \frac{\partial \mathbf{z}_t}{\partial \mathbf{h}_{t-1}}$$

Expanding the candidate state derivative:
$$\frac{\partial \tilde{\mathbf{h}}_t}{\partial \mathbf{h}_{t-1}} = \mathbf{U}_h^T \text{diag}(1 - \tilde{\mathbf{h}}_t^2) \text{diag}(\mathbf{r}_t) + \dots$$

When the update gate is closed ($\mathbf{z}_t \approx \mathbf{0}$):

$$\frac{\partial \mathbf{h}_t}{\partial \mathbf{h}_{t-1}} \approx \text{diag}(\mathbf{1} - \mathbf{0}) = \mathbf{I}$$

Over an arbitrary backward unrolling distance $\tau = t - k$:

$$\frac{\partial \mathbf{h}_t}{\partial \mathbf{h}_k} = \prod_{j=k+1}^t \frac{\partial \mathbf{h}_j}{\partial \mathbf{h}_{j-1}} \approx \prod_{j=k+1}^t \text{diag}(1 - \mathbf{z}_j)$$

If $\mathbf{z}_j \to \mathbf{0}$ for intermediate steps, the unrolled Jacobian product reduces to the **identity operator $\mathbf{I}$**. Like the LSTM cell state, the GRU possesses a linear, unattenuated gradient highway that bypasses squashing non-linearities!

---

### 1.3 Parameter Count Comparison: GRU vs LSTM

Let input dimension be $d$ and hidden dimension be $h$. Bias parameters are included:

| Component | Vanilla RNN | Gated Recurrent Unit (GRU) | Long Short-Term Memory (LSTM) |
| :--- | :--- | :--- | :--- |
| **Number of Gates** | $0$ | $2$ ($\mathbf{r}_t, \mathbf{z}_t$) | $3$ ($\mathbf{f}_t, \mathbf{i}_t, \mathbf{o}_t$) |
| **State Vectors** | $1$ ($\mathbf{h}_t$) | $1$ ($\mathbf{h}_t$) | $2$ ($\mathbf{h}_t, \mathbf{C}_t$) |
| **Input Weights $\mathbf{W}$** | $h \times d$ | $3 \times (h \times d)$ | $4 \times (h \times d)$ |
| **Recurrent Weights $\mathbf{U}$** | $h \times h$ | $3 \times (h \times h)$ | $4 \times (h \times h)$ |
| **Biases $\mathbf{b}$** | $h$ | $3 \times h$ (or $6h$ in PyTorch) | $4 \times h$ (or $8h$ in PyTorch) |
| **Total Parameters** | $\approx h(d + h)$ | **$\approx 3h(d + h)$** | **$\approx 4h(d + h)$** |

**Theoretical Efficiency Ratio:**
$$\frac{\text{Params}_{\text{GRU}}}{\text{Params}_{\text{LSTM}}} = \frac{3h(d + h)}{4h(d + h)} = \mathbf{0.75} \quad (\mathbf{25\%\text{ Parameter Reduction}})$$

In high-throughput distributed serving, this $25\%$ reduction translates directly to a $25\%$ reduction in memory bandwidth consumption, allowing significantly larger batch sizes and higher token throughput on GPU inference clusters.

---

## 2. Bidirectional Sequence Encoders (BiRNN / BiGRU / BiLSTM)

In unidirectional sequence models, the hidden representation $\mathbf{h}_t$ depends exclusively on the causal history:
$$\mathbf{h}_t = f(\mathbf{x}_1, \mathbf{x}_2, \dots, \mathbf{x}_t)$$

In linguistic and temporal analysis, many token ambiguities cannot be resolved without examining subsequent tokens. Consider the sentences:
1. *"The **bank** of the river was muddy."*
2. *"The **bank** approved the home loan."*

At the moment the word *"bank"* is ingested at $t=2$, a unidirectional model has seen only *["The", "bank"]*. The semantic representation is completely ambiguous.

**Step 1: Run independent forward and backward recurrences**

```mermaid
flowchart TD
    X["x1 to x2 to x3"] --> F["Forward GRU<br/>h_fwd1 to h_fwd2 to h_fwd3"]
    X --> B["Backward GRU<br/>h_bwd3 to h_bwd2 to h_bwd1"]
```

**Step 2: Concatenate contexts at each position**

```mermaid
flowchart TD
    F["h_t^{fwd}"] --> C["h_t^{bi} = [h_t^{fwd} ; h_t^{bwd}]"]
    B["h_t^{bwd}"] --> C
    C --> Y["Softmax(W_out h_t^{bi} + b_out)"]
```

### 2.1 Formal Bidirectional Mechanics

A Bidirectional RNN creates two independent parameter sets:
1. **Forward Recurrent Network ($\overrightarrow{\mathbf{\Theta}}$):** Unrolls from $t = 1$ to $T$:
   $$\overrightarrow{\mathbf{h}}_t = \text{GRU}_{fwd}(\mathbf{x}_t, \overrightarrow{\mathbf{h}}_{t-1})$$
2. **Backward Recurrent Network ($\overleftarrow{\mathbf{\Theta}}$):** Unrolls in reverse from $t = T$ down to $1$:
   $$\overleftarrow{\mathbf{h}}_t = \text{GRU}_{bwd}(\mathbf{x}_t, \overleftarrow{\mathbf{h}}_{t+1})$$

The contextual representation at any time step $t$ is formed by concatenating both directional vectors:

$$\mathbf{h}_t^{bi} = [\overrightarrow{\mathbf{h}}_t ; \overleftarrow{\mathbf{h}}_t] \in \mathbb{R}^{2h}$$

The downstream emission or classification layer projects the concatenated representation:

$$\hat{\mathbf{y}}_t = \text{Softmax}(\mathbf{W}_{out} \mathbf{h}_t^{bi} + \mathbf{b}_{out})$$

#### The Fundamental Causality Constraint:
> [!CAUTION]
> **Strict Engineering Rule:** A bidirectional model is strictly **non-causal**. Computing $\overleftarrow{\mathbf{h}}_t$ requires access to future inputs $\mathbf{x}_{t+1}, \dots, \mathbf{x}_T$. Consequently, **bidirectional encoders cannot be used for streaming real-time inference or autoregressive generation (e.g., text generation, live speech-to-text without buffering)**. Attempting to use a BiRNN in streaming leads to either buffer starvation or future data leakage!

---

## 3. Deep Stacked Recurrent Networks & Variational Dropout

### 3.1 Vertical Hierarchical Depth

To learn hierarchical temporal representations (e.g., character $\to$ subword $\to$ phrase $\to$ discourse semantics), recurrent layers are stacked vertically:

$$\mathbf{h}_t^{(1)} = \text{GRU}^{(1)}(\mathbf{x}_t, \mathbf{h}_{t-1}^{(1)})$$

$$\mathbf{h}_t^{(l)} = \text{GRU}^{(l)}(\mathbf{h}_t^{(l-1)}, \mathbf{h}_{t-1}^{(l)}), \quad \forall l \in \{2, \dots, L\}$$

**Step 1: Stack recurrent layers with an optional residual path**

```mermaid
flowchart TD
    X["Input x_t"] --> L1["Layer 1 GRU"]
    L1 --> L2["Layer 2 GRU"]
    L1 --> A["Residual add"]
    L2 --> A
    A --> L3["Layer 3 GRU"]
```

### 3.2 The Vertical Vanishing Gradient & Residual Solutions

While LSTMs and GRUs solve the horizontal vanishing gradient across time $t \to t-k$, they do **not** solve the vertical vanishing gradient across depth $l \to l-1$. As depth $L > 4$, training collapses because intermediate Jacobian products between layers $\frac{\partial \mathbf{h}_t^{(l)}}{\partial \mathbf{h}_t^{(l-1)}}$ attenuate.

**Residual Recurrent Connections (He et al., Wu et al.):**
For all layers $l \ge 2$, add an identity shortcut:

$$\mathbf{h}_t^{(l)} = \text{GRU}^{(l)}(\mathbf{h}_t^{(l-1)}, \mathbf{h}_{t-1}^{(l)}) + \mathbf{h}_t^{(l-1)}$$

This provides a vertical gradient highway, enabling stable training of 8-layer to 16-layer recurrent networks.

### 3.3 Variational (Locked) Recurrent Dropout (Gal & Ghahramani, 2016)

Applying standard PyTorch `nn.Dropout` naively inside a recurrent loop:
```python
# NAIVE ANTIPATTERN: New random mask at every time step t!
h_t = self.gru_cell(x_t, F.dropout(h_prev, p=0.3))
```
*Why this fails:* Sampling a new independent dropout mask at each time step $t$ injects stochastic zeroing noise into the memory vector at every tick. Over $T = 50$ steps, the probability of any given memory dimension surviving uncorrupted is $(1 - p)^{50} = 0.7^{50} \approx 1.8 \times 10^{-8}$. Standard dropout obliterates long-term memory.

**Variational Dropout Formulation:**
Sample a single dropout mask $\mathbf{m} \in \{0, 1\}^h \sim \text{Bernoulli}(1 - p)$ **once per sequence**, and lock this exact mask across all temporal steps $t \in [1, T]$:

$$\mathbf{h}_{t-1}^{dropped} = \frac{1}{1 - p} (\mathbf{m} \odot \mathbf{h}_{t-1})$$

This maintains a consistent subnet throughout the temporal trajectory, regularizing recurrent connections without corrupting memory retention.

---

## 4. Constructed Engineering Scenario

### The \$3.1M Streaming Latency Timeout in Contact-Center Speech Transcription

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

**System Context:** Enterprise Contact Center Speech-to-Text & Sentiment Platform  
**Date:** January 22, 2025  
**Impact:** \$3,100,000 SLA penalty, termination of Fortune 50 banking client contract, complete collapse of real-time streaming telephony pipeline.

**Step 1: A bidirectional model blocks streaming output**

```mermaid
sequenceDiagram
    participant Gateway
    participant BiGRU as BiGRU Service
    participant Agent

    Gateway->>BiGRU: Send 200 ms audio chunks
    Note over BiGRU: Backward pass waits for end of sequence
    Note over BiGRU: Seven-minute call buffers to 128 MB
    BiGRU-->>Gateway: Queue overfill returns 504
    Gateway-->>Agent: Connection reset leaves screen blank
```

### 1. Root Cause Analysis (RCA)

the speech platform replaced its legacy HMM-GMM acoustic model with an 8-layer Stacked Bidirectional GRU to improve Word Error Rate (WER). During offline evaluation on pre-recorded benchmark datasets (LibriSpeech), the model achieved state-of-the-art $4.2\%$ WER.

When deployed to production for live telephone call transcription:
1. **The Non-Causality Trap in Streaming:** The backward GRU requires backward recurrence:
   $$\overleftarrow{\mathbf{h}}_t = f(\overleftarrow{\mathbf{h}}_{t+1}, \mathbf{x}_t)$$
   Computing the representation for the first $200\text{ms}$ chunk of audio ($\mathbf{x}_1$) requires knowing the terminal hidden state $\overleftarrow{\mathbf{h}}_T$ at the end of the entire conversation ($T = 420\text{ seconds}$).
2. **Buffer Starvation & Memory Exhaustion:** The streaming WebSocket microservice could not emit a single word until the caller hung up. It buffered millions of high-resolution audio tensors in RAM across 50,000 concurrent calls.
3. System memory exceeded physical limits ($2\text{ TB}$ RAM across cluster), triggering Linux Out-Of-Memory (`oom-killer`) terminations on all inference pods.

### 2. Architecture Remediation

- **Immediate Rollback:** Replaced the Bidirectional GRU in streaming endpoints with a **Deep Unidirectional GRU + SpecAugment**.
- **Chunked BiGRU Architecture (Latency Bounding):** For offline batch pipelines requiring bidirectional context, constrained the backward pass to finite lookahead windows (Chunked BiGRU):
  $$T_{chunk} = 1.0\text{ second (50 frames)}$$
  The model buffers at most $1.0$ second of future audio, bounding maximum streaming latency to $1000\text{ms}$ while preserving local future context.
- **Strict Architectural Linting:** Added CI/CD static analysis preventing any module containing `bidirectional=True` from being packaged into streaming inference containers.

> [!model]
> Think of the **GRU update gate $\mathbf{z}_t$** as a **dimmer cross-fader** between yesterday's state $\mathbf{h}_{t-1}$ and today's candidate $\tilde{\mathbf{h}}_t$: turning $\mathbf{z}_t \to 0$ holds the previous state indefinitely, while turning $\mathbf{z}_t \to 1$ overwrites it cleanly.

> [!pitfall]
> **Deploying `bidirectional=True` in a real-time streaming endpoint or applying fresh `nn.Dropout` at every time step.** A backward RNN cannot compute $\overleftarrow{\mathbf{h}}_1$ until the end-of-stream token $T$ arrives (destroying streaming latency), and resampling dropout masks at every step injects high-frequency noise that erodes recurrent memory.

---

## Build it step by step

### Try It Live (Browser Python)

Run this pure-Python snippet (standard library only) to trace 1D GRU convex interpolation and generate a locked Variational Dropout mask reused across all time steps:

```python
import math, random

def sig(z):
    return 1.0 / (1.0 + math.exp(-z))

def gru_step(x, h_prev):
    z = sig(0.8 * x + 0.4 * h_prev)          # update gate
    r = sig(0.5 * x + 0.5 * h_prev)          # reset gate
    h_tilde = math.tanh(1.2 * x + 0.6 * (r * h_prev))
    h = (1.0 - z) * h_prev + z * h_tilde     # convex interpolation
    return z, r, h

h = 0.0
for t, x in enumerate([1.0, 0.0, 0.0, 0.0]):
    z, r, h = gru_step(x, h)
    print(f"t={t}: z={z:.3f}, r={r:.3f}, h={h:.4f}")

random.seed(42)
p_drop = 0.2
scale = 1.0 / (1.0 - p_drop)
var_mask = [0.0 if random.random() < p_drop else scale for _ in range(5)]
print(f"Locked variational mask (reused across all t): {var_mask}")
```

**Expected output:**
```text
t=0: z=0.690, r=0.622, h=0.5752
t=1: z=0.557, r=0.571, h=0.3632
t=2: z=0.536, r=0.545, h=0.2318
t=3: z=0.523, r=0.529, h=0.1490
Locked variational mask (reused across all t): [1.25, 0.0, 1.25, 1.25, 1.25]
```

Below is a complete, self-contained, and runnable PyTorch implementation featuring:
1. Fused GRU Cell written from scratch with CUDA-optimized layout.
2. Bidirectional Sequence Encoder with true forward and backward concatenation.
3. Deep Multi-Layer Stacked GRU with **Inter-Layer Residual Skip Connections**.
4. **Locked Variational Dropout** across time steps.
5. Verification suite verifying bidirectionality context flow and gradient stability.

```python
"""
Production Deep Residual Bidirectional GRU from Scratch in PyTorch.
Features:
- Fused gate calculations
- Bidirectional unrolling and terminal state packing
- Residual inter-layer skip connections
- Variational (locked) recurrent dropout
- Verification test suite
"""

from typing import List, Optional, Tuple

import torch
import torch.nn as nn
import torch.nn.functional as F


# =====================================================================
# 1. VARIATIONAL (LOCKED) DROPOUT
# =====================================================================

class VariationalDropout(nn.Module):
    """
    Applies the same dropout mask across all time steps of a sequence.
    Preserves memory states without accumulating stochastic destructive noise.
    """
    def __init__(self, p: float = 0.2) -> None:
        super().__init__()
        self.p = p

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x shape: (B, T, D)
        if not self.training or self.p == 0.0:
            return x

        # Sample mask of shape (B, 1, D) and broadcast across T
        mask = torch.empty(x.size(0), 1, x.size(2), device=x.device).bernoulli_(1.0 - self.p)
        mask = mask / (1.0 - self.p)
        return x * mask


# =====================================================================
# 2. FUSED GRU CELL FROM SCRATCH
# =====================================================================

class ProductionGRUCellFromScratch(nn.Module):
    """
    Fused GRU Cell matching PyTorch's native CUDA-optimized formulation:
    r_t = sigmoid(W_ir x_t + b_ir + W_hr h_{t-1} + b_hr)
    z_t = sigmoid(W_iz x_t + b_iz + W_hz h_{t-1} + b_hz)
    n_t = tanh(W_in x_t + b_in + r_t * (W_hn h_{t-1} + b_hn))
    h_t = (1 - z_t) * n_t + z_t * h_{t-1}
    """
    def __init__(self, input_dim: int, hidden_dim: int) -> None:
        super().__init__()
        self.input_dim = input_dim
        self.hidden_dim = hidden_dim

        # Fused weights: 3 * H for [r, z, candidate]
        self.weight_ih = nn.Parameter(torch.empty(3 * hidden_dim, input_dim))
        self.weight_hh = nn.Parameter(torch.empty(3 * hidden_dim, hidden_dim))
        self.bias_ih = nn.Parameter(torch.empty(3 * hidden_dim))
        self.bias_hh = nn.Parameter(torch.empty(3 * hidden_dim))

        self.reset_parameters()

    def reset_parameters(self) -> None:
        stdv = 1.0 / (self.hidden_dim ** 0.5)
        for w in [self.weight_ih, self.weight_hh]:
            nn.init.uniform_(w, -stdv, stdv)
        nn.init.zeros_(self.bias_ih)
        nn.init.zeros_(self.bias_hh)

    def forward(
        self,
        x_t: torch.Tensor,       # Shape: (B, input_dim)
        h_prev: torch.Tensor,    # Shape: (B, hidden_dim)
    ) -> torch.Tensor:
        H = self.hidden_dim

        # Compute affine projections for input and hidden
        gi = F.linear(x_t, self.weight_ih, self.bias_ih)       # (B, 3*H)
        gh = F.linear(h_prev, self.weight_hh, self.bias_hh)    # (B, 3*H)

        # Chunk into reset, update, and candidate projections
        i_r, i_z, i_n = gi.chunk(3, dim=1)
        h_r, h_z, h_n = gh.chunk(3, dim=1)

        # Reset and Update Gates
        r_t = torch.sigmoid(i_r + h_r)
        z_t = torch.sigmoid(i_z + h_z)

        # Candidate State (r_t modulates the historical projection)
        n_t = torch.tanh(i_n + r_t * h_n)

        # Convex combination
        h_t = (1.0 - z_t) * n_t + z_t * h_prev
        return h_t


# =====================================================================
# 3. BIDIRECTIONAL GRU LAYER
# =====================================================================

class BidirectionalGRULayer(nn.Module):
    """
    Unrolls forward and backward GRU streams across time and concatenates outputs.
    """
    def __init__(self, input_dim: int, hidden_dim: int) -> None:
        super().__init__()
        self.hidden_dim = hidden_dim
        self.forward_cell = ProductionGRUCellFromScratch(input_dim, hidden_dim)
        self.backward_cell = ProductionGRUCellFromScratch(input_dim, hidden_dim)

    def forward(
        self,
        x: torch.Tensor,  # Shape: (B, T, D)
    ) -> Tuple[torch.Tensor, torch.Tensor]:
        B, T, _ = x.shape
        H = self.hidden_dim

        # 1. Forward Pass (t = 0 to T-1)
        h_fwd = torch.zeros(B, H, device=x.device, dtype=x.dtype)
        fwd_outputs = []
        for t in range(T):
            h_fwd = self.forward_cell(x[:, t, :], h_fwd)
            fwd_outputs.append(h_fwd)

        # 2. Backward Pass (t = T-1 down to 0)
        h_bwd = torch.zeros(B, H, device=x.device, dtype=x.dtype)
        bwd_outputs = [None] * T
        for t in reversed(range(T)):
            h_bwd = self.backward_cell(x[:, t, :], h_bwd)
            bwd_outputs[t] = h_bwd

        # Concatenate directional representations: (B, T, 2*H)
        out_fwd = torch.stack(fwd_outputs, dim=1)
        out_bwd = torch.stack(bwd_outputs, dim=1)
        out_bi = torch.cat([out_fwd, out_bwd], dim=2)

        # Terminal state concatenation: (B, 2*H)
        terminal_states = torch.cat([fwd_outputs[-1], bwd_outputs[0]], dim=1)

        return out_bi, terminal_states


# =====================================================================
# 4. DEEP STACKED RESIDUAL GRU ENCODER
# =====================================================================

class DeepStackedResidualBiGRU(nn.Module):
    """
    Multi-layer Bidirectional GRU with residual skip connections and variational dropout.
    Enables stable training of deep recurrent representations.
    """
    def __init__(
        self,
        input_dim: int,
        hidden_dim: int,
        num_layers: int = 4,
        dropout_p: float = 0.2,
    ) -> None:
        super().__init__()
        assert num_layers >= 1, "Must have at least 1 layer."
        self.num_layers = num_layers
        self.hidden_dim = hidden_dim

        self.layers = nn.ModuleList()
        self.dropouts = nn.ModuleList()
        self.projection_shortcuts = nn.ModuleList()

        # Layer 1: input_dim -> 2 * hidden_dim
        self.layers.append(BidirectionalGRULayer(input_dim, hidden_dim))
        self.dropouts.append(VariationalDropout(dropout_p))
        
        # Projection shortcut for layer 1 if input_dim != 2 * hidden_dim
        if input_dim != 2 * hidden_dim:
            self.projection_shortcuts.append(nn.Linear(input_dim, 2 * hidden_dim))
        else:
            self.projection_shortcuts.append(nn.Identity())

        # Layers 2..L: 2 * hidden_dim -> 2 * hidden_dim
        for _ in range(1, num_layers):
            self.layers.append(BidirectionalGRULayer(2 * hidden_dim, hidden_dim))
            self.dropouts.append(VariationalDropout(dropout_p))
            self.projection_shortcuts.append(nn.Identity())

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, List[torch.Tensor]]:
        # x shape: (B, T, D)
        current_input = x
        terminal_layer_states = []

        for l in range(self.num_layers):
            # Recurrent transformation
            layer_out, term_state = self.layers[l](current_input)
            terminal_layer_states.append(term_state)

            # Residual skip connection: output = GRU(input) + shortcut(input)
            shortcut = self.projection_shortcuts[l](current_input)
            res_out = layer_out + shortcut

            # Variational dropout
            current_input = self.dropouts[l](res_out)

        return current_input, terminal_layer_states


# =====================================================================
# 5. VERIFICATION SUITE & SMOKE TESTS
# =====================================================================

def verify_gru_architecture() -> None:
    """
    Validates:
    1. Forward vs Backward contextual dependency (proving bidirectionality).
    2. Deep gradient propagation through residual skip connections.
    """
    print("[TEST 1] Verifying Bidirectional Information Flow...")
    torch.manual_seed(42)
    B, T, D, H = 2, 8, 4, 8

    model = DeepStackedResidualBiGRU(input_dim=D, hidden_dim=H, num_layers=2, dropout_p=0.0)
    model.eval()

    x1 = torch.randn(B, T, D)
    x2 = x1.clone()
    
    # Perturb ONLY the final token (t = T-1) of sequence 0
    x2[0, T - 1, :] += 5.0

    with torch.no_grad():
        out1, _ = model(x1)
        out2, _ = model(x2)

    # In a unidirectional model, out[:, 0, :] would be IDENTICAL because future is unseen.
    # In a bidirectional model, out[0, 0, :] MUST differ because backward stream reads t=T-1!
    diff_t0 = torch.norm(out1[0, 0, :] - out2[0, 0, :]).item()
    print(f"  Discrepancy at step 0 after perturbing step {T-1}: {diff_t0:.4f}")
    assert diff_t0 > 1e-4, "Bidirectional backward pass failed to propagate future context!"
    print("  PASS: Future perturbation successfully influenced earliest token representation.\n")

    print("[TEST 2] Verifying Vertical Gradient Flow in Deep Stacked GRU (4 Layers)...")
    deep_model = DeepStackedResidualBiGRU(input_dim=D, hidden_dim=H, num_layers=4, dropout_p=0.0)
    x = torch.randn(B, T, D, requires_grad=True)

    out, _ = deep_model(x)
    loss = out.sum()
    loss.backward()

    # Verify input receives robust non-zero gradient across 4 stacked layers
    input_grad_norm = x.grad.norm().item()
    print(f"  Input Gradient Norm across 4 residual layers: {input_grad_norm:.4f}")
    assert input_grad_norm > 1e-3, "Gradient vanished across deep stacked layers!"
    print("  PASS: Residual skip connections preserved vertical gradient flow.")


if __name__ == "__main__":
    verify_gru_architecture()
```

---

## Interview practice

### Question 1: When is GRU strictly preferred over LSTM, and conversely, in what specific tasks does LSTM systematically outperform GRU?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
The choice between GRU and LSTM is governed by representational inductive bias and hardware constraints:

**When GRU is Preferred:**
1. **Low-Latency Edge & Embedded Systems:** GRU's $25\%$ fewer parameters and absence of a separate cell state buffer reduce GPU/SRAM memory footprint and memory bandwidth contention, yielding higher frame rates on edge hardware (Raspberry Pi, Jetson, Apple Neural Engine).
2. **Small to Medium Datasets:** Because GRU has fewer parameters, it exhibits lower VC-dimension and lower sample complexity, making it less prone to overfitting on limited training corpora (e.g., specialized medical records, low-resource NLP).
3. **Faster Convergence:** With fewer gating interactions, empirical training reaches convergence in $15-20\%$ fewer epochs.

**When LSTM Systematically Outperforms GRU:**
1. **Long-Horizon Sequential Counting & Arithmetic:** As proven by Weiss et al. (2018), the LSTM cell state is an unbounded linear accumulator ($\mathbf{C}_t = \mathbf{C}_{t-1} + \dots$), allowing it to strictly track context counts over arbitrary temporal spans. The GRU uses convex combination ($\mathbf{h}_t = (1 - \mathbf{z}_t)\mathbf{h}_{t-1} + \mathbf{z}_t \tilde{\mathbf{h}}_t$); because $\mathbf{h}_t$ is bounded by $\tanh$, it cannot perform unbounded counting and struggles with formal language recognition ($a^n b^n c^n$).
2. **Complex Multi-Turn Context Segregation:** In ultra-long sequences (e.g., full-document summarization, genomics), the explicit decoupling between the long-term memory carousel ($\mathbf{C}_t$) and the working output filter ($\mathbf{o}_t$) gives LSTM greater expressive isolation than GRU's coupled state.

</details>

---

### Question 2: Why does PyTorch compute candidate hidden state using two separate biases: $\tanh(\mathbf{W}_{in}\mathbf{x} + \mathbf{b}_{in} + \mathbf{r} \odot (\mathbf{W}_{hn}\mathbf{h} + \mathbf{b}_{hn}))$ instead of Cho's original formula $\tanh(\mathbf{W}_n \mathbf{x} + \mathbf{U}_n(\mathbf{r} \odot \mathbf{h}) + \mathbf{b})$?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
This discrepancy represents a profound hardware-systems optimization:
In Cho et al.'s original mathematical formula:
$$\mathbf{a}_t = \mathbf{W}_n \mathbf{x}_t + \mathbf{U}_n (\mathbf{r}_t \odot \mathbf{h}_{t-1}) + \mathbf{b}$$
Notice the dependency graph: the matrix multiplication with $\mathbf{U}_n$ **cannot begin until $\mathbf{r}_t$ has been computed and element-wise multiplied with $\mathbf{h}_{t-1}$**. This serializes the execution, creating an unavoidable CUDA thread stall.

**PyTorch's Fused Formulation:**
By splitting the transformation into:
$$\mathbf{a}_t = (\mathbf{W}_{in}\mathbf{x}_t + \mathbf{b}_{in}) + \mathbf{r}_t \odot (\mathbf{W}_{hn}\mathbf{h}_{t-1} + \mathbf{b}_{hn})$$
PyTorch can compute **all matrix multiplications simultaneously** at the beginning of the time step:
1. Pre-compute $\mathbf{W}_{ih} \mathbf{x}_t \in \mathbb{R}^{3H}$ via a single input GEMM.
2. Pre-compute $\mathbf{W}_{hh} \mathbf{h}_{t-1} \in \mathbb{R}^{3H}$ via a single recurrent GEMM.
3. Both heavy matrix multiplications launch in parallel on Tensor Cores.
4. The remaining operations ($\sigma$, $\odot$, $\tanh$) are light element-wise streaming operations fused into a single downstream CUDA kernel.

This mathematical refactoring delivers up to a **$2.5\times$ speedup** on NVIDIA hardware.

</details>

---

### Question 3: In PyTorch `nn.GRU(bidirectional=True)`, how are the output tensors and hidden state tensors formatted? How do you extract the final forward and backward representations?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
Given an input batch of shape $(B, T, D)$:
1. **The Output Tensor (`output`):**  
   Shape is $(B, T, 2 \times H)$ when `batch_first=True`.
   - `output[:, :, :H]` contains the forward hidden states $\overrightarrow{\mathbf{h}}_1, \dots, \overrightarrow{\mathbf{h}}_T$.
   - `output[:, :, H:]` contains the backward hidden states $\overleftarrow{\mathbf{h}}_1, \dots, \overleftarrow{\mathbf{h}}_T$.
2. **The Terminal Hidden Tensor (`h_n`):**  
   Shape is $(\text{num\_layers} \times 2, B, H)$.
   For layer 0:
   - `h_n[0]` is the terminal forward state at step $T$: $\overrightarrow{\mathbf{h}}_T$.
   - `h_n[1]` is the terminal backward state at step $1$: $\overleftarrow{\mathbf{h}}_1$!
   
**Common Production Bug:**  
Engineers frequently attempt to extract the backward terminal state from `output[:, -1, H:]`. This is disastrous: `output[:, -1, H:]` is $\overleftarrow{\mathbf{h}}_T$, which is the *initial step* of the backward pass (having processed only token $T$)!  
The true backward representation over the entire sequence lives at `output[:, 0, H:]`, which is identical to `h_n[1]`.

</details>

---

### Question 4: Why does stacking more than 4 recurrent layers fail without residual connections, even if each individual layer uses GRU or LSTM cells?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
Gated cells (LSTM/GRU) provide an additive gradient highway along the **horizontal temporal axis** ($t \to t-1$). However, along the **vertical architectural axis** ($l \to l-1$), the recurrence provides zero highway protection.

Let the activation at layer $l$ and step $t$ be $\mathbf{h}_t^{(l)} = \text{GRU}^{(l)}(\mathbf{h}_t^{(l-1)}, \mathbf{h}_{t-1}^{(l)})$.
The vertical Jacobian is:
$$\frac{\partial \mathbf{h}_t^{(l)}}{\partial \mathbf{h}_t^{(l-1)}} = \mathbf{W}_{ih}^{(l) T} \text{diag}(\dots)$$
Across a stack of $L$ layers:
$$\frac{\partial \mathcal{L}}{\partial \mathbf{h}_t^{(1)}} = \left( \prod_{l=2}^L \frac{\partial \mathbf{h}_t^{(l)}}{\partial \mathbf{h}_t^{(l-1)}} \right) \frac{\partial \mathcal{L}}{\partial \mathbf{h}_t^{(L)}}$$
This vertical chain is a pure multiplicative product of non-orthogonal weight matrices and activation derivatives—identically matching the degradation problem of deep plain feedforward networks. Adding residual connections ($\mathbf{h}_t^{(l)} = \text{GRU}(\mathbf{h}_t^{(l-1)}) + \mathbf{h}_t^{(l-1)}$) introduces $\mathbf{I}$ into every vertical Jacobian term, ensuring unattenuated vertical gradient flow.

</details>

---

### Question 5: Can you initialize a unidirectional decoder with the terminal states of a bidirectional encoder in Seq2Seq models? What are the standard architectural patterns?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
Yes, but dimensionality and semantics must be aligned:
- The bidirectional encoder emits forward terminal state $\overrightarrow{\mathbf{h}}_T \in \mathbb{R}^{H}$ and backward terminal state $\overleftarrow{\mathbf{h}}_1 \in \mathbb{R}^{H}$.
- The unidirectional decoder requires an initial state $\mathbf{s}_0 \in \mathbb{R}^{H_{dec}}$.

**Standard Production Patterns:**
1. **Linear Projection (Recommended Standard):**
   Concatenate the encoder terminal states and project via a learned affine layer:
   $$\mathbf{s}_0 = \tanh(\mathbf{W}_{bridge} [\overrightarrow{\mathbf{h}}_T ; \overleftarrow{\mathbf{h}}_1] + \mathbf{b}_{bridge})$$
   Where $\mathbf{W}_{bridge} \in \mathbb{R}^{H_{dec} \times 2H_{enc}}$.
2. **Dimension Matching ($H_{dec} = 2H_{enc}$):**
   Directly set $\mathbf{s}_0 = [\overrightarrow{\mathbf{h}}_T ; \overleftarrow{\mathbf{h}}_1]$.
3. **Forward-Only Initialization (Suboptimal):**
   Discarding $\overleftarrow{\mathbf{h}}_1$ and setting $\mathbf{s}_0 = \overrightarrow{\mathbf{h}}_T$. This causes information loss because $\overleftarrow{\mathbf{h}}_1$ contains the backward summary focused on the start of the source sentence.

</details>

---

## Check your understanding

1. **Verify Cho vs PyTorch GRU Speed:** Implement both Cho's serial GRU and PyTorch's parallel-GEMM GRU in PyTorch. Measure forward pass speed over $1,000$ iterations with $B=64, T=100, D=256, H=512$. Verify the GEMM fusion speedup.
2. **Variational Dropout Proof:** Train a 2-layer BiGRU on synthetic noise data. Compare validation loss curves between standard temporal dropout (`nn.Dropout` per step) and `VariationalDropout`. Observe how standard dropout degrades effective sequence memory.
3. **Bidirectional State Extraction Unit Test:** Write an automated test that feeds palindromic sequences to `BidirectionalGRULayer` and mathematically asserts the symmetry of the forward and backward representations.

---

## Master Cheat Sheet

> [!cheatsheet] GRU, Bidirectional RNNs & Stacked Layers — Master Cheat Sheet
> ### 1. GRU Equations
> - Update gate: $\mathbf{z}_t = \sigma(\mathbf{W}_{xz}\mathbf{x}_t + \mathbf{W}_{hz}\mathbf{h}_{t-1} + \mathbf{b}_z)$
> - Reset gate: $\mathbf{r}_t = \sigma(\mathbf{W}_{xr}\mathbf{x}_t + \mathbf{W}_{hr}\mathbf{h}_{t-1} + \mathbf{b}_r)$
> - Candidate: $\tilde{\mathbf{h}}_t = \tanh(\mathbf{W}_{xh}\mathbf{x}_t + \mathbf{r}_t \odot (\mathbf{W}_{hh}\mathbf{h}_{t-1} + \mathbf{b}_{hh}) + \mathbf{b}_{xh})$
> - State update: $\mathbf{h}_t = (1 - \mathbf{z}_t) \odot \mathbf{h}_{t-1} + \mathbf{z}_t \odot \tilde{\mathbf{h}}_t$
>
> ### 2. Architectural Trade-Offs
> - **GRU vs LSTM:** $3\times$ RNN params (25% fewer than LSTM), single state $\mathbf{h}_t$, lower VRAM, slightly weaker on strict unbounded counting tasks.
> - **BiRNN:** Outputs $[\overrightarrow{\mathbf{h}}_t ; \overleftarrow{\mathbf{h}}_t] \in \mathbb{R}^{2H}$; bridge to decoder via $\mathbf{s}_0 = \tanh(\mathbf{W}_{bridge}[\overrightarrow{\mathbf{h}}_T ; \overleftarrow{\mathbf{h}}_1] + \mathbf{b})$.
> - **Variational Dropout:** Sample mask once per sequence $(B, 1, H)$ and broadcast over all $T$ steps.
>
> ### 3. Production Checklist
> - [ ] `bidirectional=False` (or bounded chunked lookahead) for all streaming/real-time endpoints.
> - [ ] Inter-layer residual skip connections enabled when stacking $\ge 3$ recurrent layers.
> - [ ] Locked variational dropout used instead of per-step `nn.Dropout`.

---

### Quick-Fire Interview Checks

> [!interview]
> How does a GRU differ mathematically from an LSTM, and when would you pick one over the other?

<details><summary>What a strong answer covers</summary>

- GRU drops the separate cell state $\mathbf{C}_t$ and couples forget/input into a single convex update gate $\mathbf{z}_t$: $\mathbf{h}_t = (1-\mathbf{z}_t)\odot\mathbf{h}_{t-1} + \mathbf{z}_t\odot\tilde{\mathbf{h}}_t$.
- GRU has 3 gate projections (25% fewer parameters and lower VRAM than LSTM's 4), making it faster on smaller datasets or edge devices; LSTM's separate $\mathbf{C}_t$ and output gate can outperform on long-horizon counting or deeply nested syntax.

</details>

> [!interview]
> Why is `bidirectional=True` catastrophic in a streaming speech or telemetry inference pipeline?

<details><summary>What a strong answer covers</summary>

- The backward pass $\overleftarrow{\mathbf{h}}_t$ depends on future tokens $\mathbf{x}_T, \dots, \mathbf{x}_{t+1}$ and cannot emit $\overleftarrow{\mathbf{h}}_1$ until the entire sequence ends.
- Streaming endpoints must either use unidirectional RNNs or Chunked BiRNNs with a bounded lookahead buffer (e.g., 1.0 s).

</details>

> [!interview]
> Why does naive per-step dropout fail in recurrent networks, and how does Variational Dropout fix it?

<details><summary>What a strong answer covers</summary>

- Sampling a fresh dropout mask at every step $t$ multiplies the hidden state by an independent random mask $T$ times, causing exponential signal attenuation and unstable gradients.
- Variational Dropout samples one mask per sequence and reuses it identically across all $t = 1 \dots T$, preserving the recurrent pathway.

</details>

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question GRU, BiRNN & Stacked Layers Quiz](/practice/quiz/nn03-03-gru-birnn-stacked/).

<details>
<summary><strong>1. What percentage of parameters does a GRU save compared to an LSTM of the same hidden size?</strong></summary>

25%: a GRU has 3 gate projections ($\mathbf{z}, \mathbf{r}, \tilde{\mathbf{h}}$) compared to an LSTM's 4 ($\mathbf{f}, \mathbf{i}, \tilde{\mathbf{C}}, \mathbf{o}$).
</details>

<details>
<summary><strong>2. In the GRU state update $\mathbf{h}_t = (1 - \mathbf{z}_t)\odot \mathbf{h}_{t-1} + \mathbf{z}_t \odot \tilde{\mathbf{h}}_t$, what happens when $\mathbf{z}_t \to 0$?</strong></summary>

The network copies $\mathbf{h}_{t-1}$ directly to $\mathbf{h}_t$, ignoring the new candidate $\tilde{\mathbf{h}}_t$ and preserving long-term state and gradients.
</details>

<details>
<summary><strong>3. What is the output feature dimension at each time step of a Bidirectional GRU with `hidden_size=H`?</strong></summary>

$2H$, because it concatenates the forward hidden state $\overrightarrow{\mathbf{h}}_t \in \mathbb{R}^H$ and backward hidden state $\overleftarrow{\mathbf{h}}_t \in \mathbb{R}^H$.
</details>

<details>
<summary><strong>4. Why does PyTorch's GRU compute $\mathbf{W}_{hh}\mathbf{h}_{t-1} + \mathbf{b}_{hh}$ before multiplying by $\mathbf{r}_t$ instead of $\mathbf{W}_{hh}(\mathbf{r}_t \odot \mathbf{h}_{t-1})$?</strong></summary>

Computing $\mathbf{W}_{hh}\mathbf{h}_{t-1}$ first lets PyTorch fuse all three recurrent projections ($\mathbf{z}, \mathbf{r}, \tilde{\mathbf{h}}$) into a single $(3H \times H)$ GEMM kernel launch.
</details>

<details>
<summary><strong>5. How should you initialize a unidirectional decoder's initial state $\mathbf{s}_0$ from a Bidirectional encoder?</strong></summary>

Concatenate both terminal states $[\overrightarrow{\mathbf{h}}_T ; \overleftarrow{\mathbf{h}}_1]$ and project through a learned $\tanh(\mathbf{W}_{bridge}[\overrightarrow{\mathbf{h}}_T ; \overleftarrow{\mathbf{h}}_1] + \mathbf{b}_{bridge})$ layer.
</details>

<details>
<summary><strong>6. What is the key rule of Variational Dropout in RNNs?</strong></summary>

Sample the dropout mask once per sequence and apply that exact same locked mask at every time step $t = 1 \dots T$.
</details>

---

## References

- [Hochreiter & Schmidhuber (1997), *Long Short-Term Memory*](https://www.bioinf.jku.at/publications/older/2604.pdf)
- [Bahdanau et al. (2015), *Neural Machine Translation by Jointly Learning to Align and Translate*](https://arxiv.org/abs/1409.0473)
- [Vaswani et al. (2017), *Attention Is All You Need*](https://arxiv.org/abs/1706.03762)

## Summary

- The GRU simplifies the LSTM into a single state $\mathbf{h}_t$ controlled by an update gate $\mathbf{z}_t$ and reset gate $\mathbf{r}_t$, saving 25% of parameters and memory traffic.
- Bidirectional encoders concatenate forward and backward states $[\overrightarrow{\mathbf{h}}_t ; \overleftarrow{\mathbf{h}}_t]$ for offline tasks, but require unidirectional or bounded-chunk designs in streaming inference.
- Deep stacked RNNs rely on inter-layer residual connections to prevent vertical vanishing gradients and locked Variational Dropout to regularize without erasing temporal memory.
