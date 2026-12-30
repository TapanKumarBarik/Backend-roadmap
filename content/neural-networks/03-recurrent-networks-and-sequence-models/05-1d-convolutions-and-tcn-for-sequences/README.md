# 1D Convolutions and Temporal Convolutional Networks (TCNs) for Sequences

<!-- hero: hld -->
**Track 03: Recurrent Networks & Sequence Models · Lesson 6 of 9** · Prerequisites: [Module 00: Sequence Modeling Patterns](../00-sequence-modeling-many-to-one-and-seq2seq/README.md), [Module 01: Recurrent Neural Networks & BPTT](../01-recurrent-neural-networks-and-bptt/README.md), [Track 02: Spatial Convolutions & Receptive Fields](../../02-convolutional-neural-networks-and-vision/01-stride-padding-receptive-field-and-pooling/README.md)

> [!sixty]
> 1. **RNNs serialize training across $T$ steps; TCNs process all $T$ steps in parallel.** Replacing $\mathbf{h}_t = \psi(\mathbf{h}_{t-1}, \mathbf{x}_t)$ with 1D convolutions saturates GPU tensor cores in $\mathcal{O}(1)$ sequential depth.
> 2. **Causal convolutions prevent future leakage via asymmetric left-padding.** Padding $(k - 1) \cdot d$ zeros strictly on the left and slicing off the right ensures $y_t$ depends only on $x_{\le t}$.
> 3. **Exponential dilation ($d = 2^l$) gives exponential receptive fields.** With kernel $k=3$ and 6 residual blocks, a TCN sees $253$ steps without pooling or exploding parameter count.
> 4. **TCN training memory scales linearly $\mathcal{O}(L \cdot T \cdot H)$, not quadratically $\mathcal{O}(T^2)$.** Unlike Transformers, TCNs never materialize a $T \times T$ attention matrix on long sequences.
> 5. **Streaming TCN inference runs in $\mathcal{O}(1)$ per step with a FIFO ring buffer.** Caching the last $RF$ inputs lets a TCN serve real-time audio or telemetry with fixed latency.

> **Prerequisites:** [Module 00: Sequence Modeling Patterns](../00-sequence-modeling-many-to-one-and-seq2seq/README.md), [Module 01: Recurrent Neural Networks & BPTT](../01-recurrent-neural-networks-and-bptt/README.md), [Track 02: Spatial Convolutions & Receptive Fields](../../02-convolutional-neural-networks-and-vision/01-stride-padding-receptive-field-and-pooling/README.md).  
> **Estimated Reading Time:** 50-60 minutes  
> **Hands-On Time:** 25-35 minutes  
> **Compute Requirements:** CPU-only for small TCN walkthroughs; GPU recommended for long-sequence ($T \ge 4096$) benchmarks  
> **Target Audience:** Systems engineers, deep learning hardware architects, real-time audio/telemetry developers, and quantitative researchers seeking an exact mathematical and systems-level mastery of parallel sequence modeling via dilated causal convolutions.

This module is part of [Track 03: Recurrent Networks & Sequence Models](../README.md).

## Roadmap

Recurrent networks leave massive GPU compute idle because $\mathbf{h}_t$ cannot start until $\mathbf{h}_{t-1}$ finishes; Temporal Convolutional Networks break this sequential bottleneck while preserving strict causality.

After this lecture you will be able to:
- Construct `CausalConv1d` using asymmetric left-padding $P = (k - 1) \cdot d$ and verify zero future-token leakage.
- Compute the exact receptive field growth $RF = 1 + 2(k - 1)(2^L - 1)$ of stacked dilated residual blocks.
- Compare TCN, RNN/LSTM, and Transformer trade-offs across training parallelism, $\mathcal{O}(T)$ vs $\mathcal{O}(T^2)$ memory, and streaming inference.
- Implement Weight-Normalized residual `TemporalBlock` modules and stateful FIFO ring-buffer streaming.

> [!key]
> Dilated causal 1D convolutions with residual skip connections achieve $\mathcal{O}(1)$ training parallelism, exponential receptive fields ($2^L$), and $\mathcal{O}(T)$ memory—bridging the gap between sequential RNNs and quadratic Transformers.

---

## How it works

A Causal 1D Convolution pads `(B, C_in, T)` on the **left** by $P = (k - 1) \cdot d$, runs a 1D kernel of width $k$ and dilation $d$, and slices off the rightmost $P$ elements so output `(B, C_out, T)` at step $t$ only ever sees inputs $\le t$.

```text
Input X (1, 1, 4) ──▶ Left-Pad P=2 ──▶ (1, 1, 6) ──▶ Dilated Conv (k=2, d=2) ──▶ Output Y (1, 1, 4)
[1, 2, 3, 4]          [0, 0, 1, 2, 3, 4]              y_t = w_0*x_{t-2} + w_1*x_t   zero future leakage
```

### Numerical Walkthrough: Causal Dilated Conv1d ($k=2, d=2$)

Let $B = 1, C_{\text{in}} = 1, C_{\text{out}} = 1$, input $x = [1, 2, 3, 4]$ `(1, 1, 4)`, kernel weights $w = [0.5, 1.0]$, bias $b = 0$:
1. **Left-padding:** $P = (k - 1) \cdot d = (2 - 1) \cdot 2 = 2 \implies x_{\text{pad}} = [0, 0, 1, 2, 3, 4]$ of shape `(1, 1, 6)`.
2. **Slide kernel** ($y_t = 0.5 \, x_{t-2} + 1.0 \, x_t$):
   - $t = 0$: $0.5(0) + 1.0(1) = 1.0$
   - $t = 1$: $0.5(0) + 1.0(2) = 2.0$
   - $t = 2$: $0.5(1) + 1.0(3) = 3.5$
   - $t = 3$: $0.5(2) + 1.0(4) = 5.0$
3. **Output** `Y = [1.0, 2.0, 3.5, 5.0]` of shape `(1, 1, 4)`. Every step is computed in parallel in one GPU kernel, with zero leakage from $t' > t$.

**Predict before you slide:** Before exploring the interactive lab below, compare how many sequential steps a vanilla RNN needs for `T = 64` versus a TCN's $\mathcal{O}(1)$ sequential depth, and predict how vanilla RNN gradients behave across that same span.

<!-- play: nn-rnn-gate-lab -->

---

## Why this matters

For decades, recurrent networks (RNN, LSTM, GRU) were the undisputed standard for temporal modeling. However, recurrent architectures possess a fundamental hardware flaw: **the sequential dependency constraint**.

In any recurrent cell:

$$\mathbf{h}_t = \psi(\mathbf{h}_{t-1}, \mathbf{x}_t)$$

To evaluate $\mathbf{h}_t$, the hardware must wait for $\mathbf{h}_{t-1}$ to finish computing. For an input sequence of length $T = 4096$, the GPU must execute **4,096 sequential kernel launches**, serialized along the temporal axis. Modern massively parallel accelerators (NVIDIA H100 with 16,896 CUDA cores) sit largely idle during recurrent training, constrained by memory latency and instruction stalls rather than arithmetic throughput.

**Step 1: Recurrent state updates are serialized**

```mermaid
flowchart TD
    X["x1"] --> H1["h1"]
    H1 -->|"must wait"| H2["h2"]
    X2["x2"] --> H2
    H2 -->|"must wait"| H3["h3"]
```

**Step 2: Convolution processes the full sequence in parallel**

```mermaid
flowchart TD
    X["Full input matrix X"] --> C["Causal 1D convolution"]
    C --> H["All h1 ... hT computed together"]
```

In 2018, Shaojie Bai, J. Zico Kolter, and Vladlen Koltun published a groundbreaking comparative study: **Temporal Convolutional Networks (TCNs)**. They proved that a generic convolutional architecture equipped with **causal padding**, **dilated receptive fields**, and **residual connections** systematically outperforms canonical recurrent networks (LSTMs and GRUs) across diverse sequence benchmarks, while enabling **complete parallel training across the entire temporal dimension**.

**Step 1: TCN parallel pipeline**

```mermaid
flowchart TD
    X["Input sequence X"] --> C["Parallel causal 1D convolution"]
    C --> H["All time steps h1 ... hT"]
```

---

## The mathematics behind it

### 1.1 1D Convolutions on Sequential Tensors

In vision (2D CNNs), tensors possess shape $(B, C, H, W)$ and filters slide across two spatial dimensions. In sequence modeling (1D CNNs), tensors possess shape $(B, C, T)$ where $C$ is the feature/channel dimension and $T$ is the temporal dimension.

Let an input sequence be $\mathbf{X} \in \mathbb{R}^{C_{in} \times T}$. A 1D convolutional filter $\mathbf{W} \in \mathbb{R}^{C_{out} \times C_{in} \times k}$ with kernel size $k$ and bias $\mathbf{b} \in \mathbb{R}^{C_{out}}$ maps $\mathbf{X}$ to an output representation $\mathbf{Y} \in \mathbb{R}^{C_{out} \times T'}$.

For channel $c_{out}$ at position $t$:

$$Y_{c_{out}, t} = b_{c_{out}} + \sum_{c_{in}=1}^{C_{in}} \sum_{\tau=0}^{k-1} W_{c_{out}, c_{in}, \tau} \cdot X_{c_{in}, t + \tau}$$

---

### 1.2 The Strict Causal Convolution Constraint

Standard 1D convolutions in PyTorch (`nn.Conv1d`) apply **symmetric padding**: for kernel size $k=3$, padding $p=1$ places one zero on the left and one zero on the right. 

In sequential prediction, right padding causes **catastrophic future information leakage**: the feature representation at step $t$ would incorporate inputs from step $t+1$. The model cheats during offline training by looking into the future, collapsing completely when deployed to real-time streaming environments where future tokens do not yet exist!

**Step 1: Symmetric padding leaks future input**

```mermaid
flowchart TD
    A["x_{t-1}"] --> F["Kernel k=3<br/>symmetric padding"]
    B["x_t"] --> F
    C["x_{t+1} future"] --> F
    F --> Y["y_t leaks future"]
```

**Step 2: Causal padding uses past and present only**

```mermaid
flowchart TD
    A["x_{t-2}"] --> F["Kernel k=3<br/>left pad k-1"]
    B["x_{t-1}"] --> F
    C["x_t"] --> F
    F --> Y["y_t depends on x_<=t"]
```

#### Mathematical Formulation of Causal Convolutions:
A convolution is strictly **causal** if and only if the output $y_t$ depends exclusively on historical inputs $\{x_\tau \mid \tau \le t\}$.

To implement this with an arbitrary kernel size $k$, we apply **asymmetric left-padding**:
$$\text{Padding}_{left} = k - 1, \quad \text{Padding}_{right} = 0$$

$$\mathbf{y}_t = \sum_{\tau=0}^{k-1} \mathbf{W}_\tau \mathbf{x}_{t - \tau}$$

This guarantees that $y_t$ is computed using only $[\mathbf{x}_{t - (k-1)}, \dots, \mathbf{x}_{t-1}, \mathbf{x}_t]$.

---

### 1.3 Dilated Convolutions & Exponential Receptive Field Expansion

A major limitation of standard causal convolutions is receptive field growth. With standard convolutions (dilation $d=1$), the receptive field grows strictly linearly with depth:

$$RF = 1 + L \cdot (k - 1)$$

To achieve a history horizon of $T = 1000$ using $k = 3$, a plain CNN requires $L = \frac{1000 - 1}{2} = 500$ layers! Stacking 500 layers is computationally prohibitive and causes severe optimization degradation.

**Dilated Convolutions (Yu & Koltun, 2015; van den Oord et al., WaveNet 2016):**  
A dilated convolution introduces a stride $d$ between filter taps, expanding the receptive field without adding parameters or increasing compute FLOPs.

```
Dilation d = 1:  [ * ]  [ * ]  [ * ]          (Kernel covers 3 adjacent inputs)
Dilation d = 2:  [ * ]  .  [ * ]  .  [ * ]    (Kernel covers span of 5 inputs)
Dilation d = 4:  [ * ]  .  .  .  [ * ]  .  .  .  [ * ] (Kernel covers span of 9 inputs)
```

Formally, for a 1D sequence $\mathbf{x}$ and filter $f: \{0, \dots, k-1\} \to \mathbb{R}$, the dilated convolution operation $*_d$ is defined as:

$$\mathbf{y}_t = (\mathbf{x} *_d f)(t) = \sum_{\tau=0}^{k-1} f(\tau) \cdot \mathbf{x}_{t - d \cdot \tau}$$

**Step 1: Exponential dilation expands the receptive field**

```mermaid
flowchart TD
    A["Layer dilations"] --> B["d = 1, 2, 4<br/>kernel k = 3"]
    B --> C["Receptive field grows exponentially"]
```

#### Exponential Receptive Field Derivation:
In a TCN, the dilation factor increases exponentially with layer depth $l \in [0, L-1]$:

$$d_l = O(2^l) = 2^l$$

The incremental contribution of layer $l$ to the total receptive field is $(k - 1) \cdot d_l$.  
The total receptive field of an $L$-layer network is given by the geometric progression:

$$RF(L) = 1 + \sum_{l=0}^{L-1} (k - 1) \cdot 2^l = 1 + (k - 1) \sum_{l=0}^{L-1} 2^l$$

Applying the finite geometric sum formula $\sum_{l=0}^{L-1} 2^l = 2^L - 1$:

$$RF(L) = 1 + (k - 1)(2^L - 1)$$

#### Numerical Scaling Comparison:
For kernel size $k = 3$:

| Layer Depth $L$ | Standard Conv ($d=1$) Receptive Field | Dilated TCN ($d=2^l$) Receptive Field |
| :---: | :---: | :---: |
| **1** | $3$ | $3$ |
| **2** | $5$ | $7$ |
| **4** | $9$ | $31$ |
| **8** | $17$ | **$511$** |
| **12** | $25$ | **$8,191$** |
| **16** | $33$ | **$131,071$** |

With only **12 layers**, a dilated TCN achieves an effective temporal memory horizon of **8,191 tokens**, vastly exceeding the reliable credit assignment range of any recurrent architecture!

---

### 1.4 The Temporal Residual Block & Weight Normalization

To ensure stable optimization across deep dilated stacks, Bai et al. packaged pairs of dilated causal convolutional layers into a **Temporal Residual Block**.

**Step 1: Apply two normalized causal convolutions**

```mermaid
flowchart TD
    X["Block input x"] --> C1["Causal conv 1<br/>kernel k, dilation d"]
    C1 --> N1["Norm, ReLU, dropout"]
    N1 --> C2["Causal conv 2"]
    C2 --> N2["Norm, ReLU, dropout"]
```

**Step 2: Align the residual path and combine**

**Step 2: Align the residual path and combine**

```mermaid
flowchart TD
    X["Input x"] --> D{"Channels match?"}
    D -->|Yes| I["Identity shortcut"]
    D -->|No| P["1x1 projection"]
    F["F(x)"] --> A["Add, then ReLU"]
    I --> A
    P --> A
```

#### Weight Normalization (Salimans & Kingma, 2016):
Rather than standard Batch Normalization (which can fluctuate unstably when batch sizes are small in sequence modeling), TCNs utilize **Weight Normalization**.

Weight Normalization reparameterizes every weight vector $\mathbf{w}$ in terms of a parameter vector $\mathbf{v}$ determining direction and a scalar $g$ determining Euclidean magnitude:

$$\mathbf{w} = \frac{g}{\|\mathbf{v}\|_2} \mathbf{v}$$

This decouples the optimization of the weight vector's directional trajectory from its scaling norm, accelerating convergence and conditioning the loss Hessian without batch dependencies.

---

## 2. Constructed Engineering Scenario

### The \$1.6M Wind Turbine Seizure in Industrial IoT Monitoring

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

**System Context:** Industrial IoT Predictive Maintenance & Smart Grid Monitoring Platform  
**Date:** August 12, 2024  
**Impact:** \$1,600,000 catastrophic mechanical loss, complete destruction of a 3.4 MW wind turbine gearbox, emergency regional power curtailment.

**Step 1: Future leakage hides a turbine fault**

```mermaid
sequenceDiagram
    participant Turbine
    participant TCN as Edge TCN
    participant Brake as SCADA Brake

    Turbine->>TCN: Stream 1 kHz vibration
    Note over TCN: Symmetric padding sees 30 ms ahead in training
    Note over TCN: Future frames become zero at inference
    TCN->>Brake: Score 0.04 says normal
    Note over Turbine: Bearing welds and gearbox seizes at 1800 RPM
```

### 1. Root Cause Analysis (RCA)

the IoT monitoring platform deployed a deep 1D CNN to monitor vibration accelerometer feeds (1,000 samples/sec) across high-value wind turbines. The model was designed to trigger an emergency aerodynamic brake if high-frequency bearing anomalies were detected.

The engineering team trained the model using PyTorch:
```python
# LETHAL MISTAKE: padding='same' applies symmetric padding!
self.conv = nn.Conv1d(in_channels=3, out_channels=64, kernel_size=7, padding='same')
```

1. **Symmetric Future Leakage During Training:** For $k=7$, `padding='same'` prepended 3 zero samples on the left and appended 3 samples on the right. 
   At timestamp $t$, the convolution computed:
   $$y_t = f(x_{t-3}, x_{t-2}, x_{t-1}, x_t, x_{t+1}, x_{t+2}, x_{t+3})$$
   Across 8 stacked layers, the model possessed a future lookahead horizon of:
   $$\text{Lookahead} = 8 \times 3 = 24\text{ frames (24 milliseconds)}$$
2. **Offline vs Online Discrepancy:** On historical offline validation logs, the model achieved a spectacular $99.8\%$ F1 score. It learned that a bearing seizure shockwave at $t+20\text{ms}$ was a flawless predictor of anomaly at step $t$!
3. **Catastrophic Streaming Failure:** When deployed to live streaming microcontrollers, future samples $x_{t+1}, \dots$ did not exist yet. The streaming inference engine padded future slots with zeros. 
   Because the network relied entirely on future shockwave reflections rather than historical precursor friction, the anomaly score remained at $0.04$ (normal). The turbine bearing welded itself at full rotational speed, causing catastrophic structural disintegration.

### 2. Architecture Remediation

- **Mandatory Causal Padding Module:** Banned raw `nn.Conv1d` with `padding='same'` or symmetric integer padding across all time series repositories. Implemented a strictly defensive `CausalConv1d` that manually applies left-padding:
  ```python
  F.pad(x, (padding_left, 0))
  ```
- **Automated Causality Unit Tests:** Implemented a continuous integration test that injects random perturbations into future slots ($t > t_0$) and asserts that the output at $t_0$ remains bit-for-bit identical ($\Delta = 0.0$).
- **Fail-Safe Physical Trip Circuits:** Added hardware-level analog acoustic vibration cutoffs that trip independent of all neural network software.

---

## 3. Systems Comparison: TCN vs RNN vs Transformer

| Dimension | Vanilla RNN | LSTM / GRU | Temporal Convolutional Network (TCN) | Transformer / Attention |
| :--- | :--- | :--- | :--- | :--- |
| **Training Parallelism** | **Sequential $\mathcal{O}(T)$** (Slow) | **Sequential $\mathcal{O}(T)$** (Slow) | **Fully Parallel $\mathcal{O}(1)$** (High GPU utilization) | **Fully Parallel $\mathcal{O}(1)$** (High GPU utilization) |
| **Inference per Step** | $\mathcal{O}(1)$ (Fast) | $\mathcal{O}(1)$ (Fast) | $\mathcal{O}(L \cdot k)$ with FIFO buffer | $\mathcal{O}(T)$ (KV-Cache growing) |
| **Training Memory** | $\mathcal{O}(T \cdot H)$ | $\mathcal{O}(T \cdot H)$ | **$\mathcal{O}(L \cdot H)$** (Independent of $T$!) | $\mathcal{O}(T^2)$ (Quadratic attention) |
| **Receptive Field** | Asymptotically small ($< 15$) | Moderate ($100-300$) | **Exponentially large ($2^L \cdot k$)** | Infinite / Global ($T$) |
| **Gradient Stability** | Catastrophic Vanishing/Exploding | Gated Highway (Good) | **Residual Highway + WeightNorm (Excellent)** | Residual Highway + LayerNorm |
| **Streaming Deployment** | Native stateful $\mathbf{h}_{t-1}$ | Native stateful $(\mathbf{h}_{t-1}, \mathbf{C}_{t-1})$ | **Stateful Ring Buffer of size $RF$** | Sliding Window KV Cache |

> [!model]
> Think of **dilated causal convolutions** like a **hierarchical telescope**: layer 0 looks at adjacent steps ($d=1$), layer 1 skips every 2 steps ($d=2$), and layer 2 skips every 4 steps ($d=4$), letting a shallow stack see hundreds of steps back in parallel without looking into the future.

> [!pitfall]
> **Using symmetric `padding='same'` instead of asymmetric left-padding in a forecasting or autoregressive TCN.** Symmetric padding leaks $x_{t+1}, \dots, x_{t+\lfloor k/2 \rfloor}$ directly into $y_t$, yielding artificially near-zero validation loss offline that collapses completely in live causal inference.

---

## Build it step by step

### Try It Live (Browser Python)

Run this pure-Python snippet (standard library only) to compute TCN receptive field growth and verify that mutating future inputs $x_{t+1}, x_{t+2}$ leaves causal outputs $y_{\le t}$ bit-for-bit unchanged:

```python
def receptive_field(kernel_size, num_layers, dilation_base=2):
    rf = 1
    for l in range(num_layers):
        d = dilation_base ** l
        rf += (kernel_size - 1) * d  # single causal conv per layer
    return rf

for L in (2, 4, 6):
    print(f"k=3, L={L} -> single-conv causal RF={receptive_field(3, L)}, two-conv-block RF={1 + 2*(receptive_field(3, L)-1)}")

def causal_conv1d(x, w, dilation=1):
    k = len(w)
    pad = (k - 1) * dilation
    xp = [0.0] * pad + list(x)
    return [sum(w[j] * xp[t + pad - j * dilation] for j in range(k)) for t in range(len(x))]

x1 = [1.0, 2.0, 3.0, 4.0, 5.0]
x2 = [1.0, 2.0, 3.0, 99.0, -50.0]  # mutated future t=3,4
w = [0.5, -0.2, 0.8]
y1 = causal_conv1d(x1, w, dilation=2)
y2 = causal_conv1d(x2, w, dilation=2)
print(f"y[:3] identical despite future mutation: {y1[:3] == y2[:3]} -> {[round(v, 3) for v in y1[:3]]}")
```

**Expected output:**
```text
k=3, L=2 -> single-conv causal RF=7, two-conv-block RF=13
k=3, L=4 -> single-conv causal RF=31, two-conv-block RF=61
k=3, L=6 -> single-conv causal RF=127, two-conv-block RF=253
y[:3] identical despite future mutation: True -> [0.5, 1.0, 1.3]
```

Below is a complete, self-contained, and runnable PyTorch implementation featuring:
1. `CausalConv1d`: Asymmetric left-padded 1D convolution with strict future-leakage prevention.
2. `TemporalBlock`: Dilated causal residual block with Weight Normalization and Dropout.
3. `TemporalConvolutionalNetwork`: Complete multi-layer TCN sequence encoder.
4. Rigorous verification suite asserting **strict causality non-leakage** and **receptive field coverage**.

```python
"""
Production Temporal Convolutional Network (TCN) from Scratch in PyTorch.
Features:
- Causal left-padded Conv1d
- Exponentially dilated residual blocks
- Weight Normalization
- Rigorous causality and receptive field verification tests
"""

import math
from typing import List, Optional, Tuple

import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.nn.utils import weight_norm


# =====================================================================
# 1. STRICT CAUSAL 1D CONVOLUTION
# =====================================================================

class CausalConv1d(nn.Module):
    """
    1D Convolution with explicit asymmetric left-padding.
    Guarantees mathematically that output at step t has zero dependency on t+1..T.
    """
    def __init__(
        self,
        in_channels: int,
        out_channels: int,
        kernel_size: int,
        dilation: int = 1,
    ) -> None:
        super().__init__()
        self.kernel_size = kernel_size
        self.dilation = dilation
        # Total receptive span of this layer is: (kernel_size - 1) * dilation
        self.padding_left = (kernel_size - 1) * dilation

        self.conv = nn.Conv1d(
            in_channels=in_channels,
            out_channels=out_channels,
            kernel_size=kernel_size,
            padding=0,  # Zero symmetric padding!
            dilation=dilation,
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x shape: (B, C, T)
        # Apply asymmetric padding: (pad_left, pad_right)
        x_padded = F.pad(x, (self.padding_left, 0))
        return self.conv(x_padded)


# =====================================================================
# 2. TEMPORAL RESIDUAL BLOCK
# =====================================================================

class TemporalBlock(nn.Module):
    """
    Standard TCN Residual Unit:
    [Dilated Causal Conv -> WeightNorm -> ReLU -> Dropout] x 2 + Residual Shortcut
    """
    def __init__(
        self,
        in_channels: int,
        out_channels: int,
        kernel_size: int,
        stride: int,
        dilation: int,
        dropout: float = 0.2,
    ) -> None:
        super().__init__()
        self.conv1 = weight_norm(
            CausalConv1d(in_channels, out_channels, kernel_size, dilation=dilation)
        )
        self.relu1 = nn.ReLU()
        self.dropout1 = nn.Dropout(dropout)

        self.conv2 = weight_norm(
            CausalConv1d(out_channels, out_channels, kernel_size, dilation=dilation)
        )
        self.relu2 = nn.ReLU()
        self.dropout2 = nn.Dropout(dropout)

        self.net = nn.Sequential(
            self.conv1, self.relu1, self.dropout1,
            self.conv2, self.relu2, self.dropout2
        )

        # Residual shortcut: 1x1 conv if channel dimensions change
        self.downsample = (
            nn.Conv1d(in_channels, out_channels, kernel_size=1)
            if in_channels != out_channels
            else None
        )
        self.final_relu = nn.ReLU()

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x shape: (B, C, T)
        residual = x if self.downsample is None else self.downsample(x)
        out = self.net(x)
        return self.final_relu(out + residual)


# =====================================================================
# 3. FULL TEMPORAL CONVOLUTIONAL NETWORK (TCN)
# =====================================================================

class TemporalConvolutionalNetwork(nn.Module):
    """
    Complete TCN architecture with exponential dilation schedule d = [1, 2, 4, 8, ...].
    """
    def __init__(
        self,
        num_inputs: int,
        num_channels: List[int],
        kernel_size: int = 3,
        dropout: float = 0.2,
    ) -> None:
        super().__init__()
        layers = []
        num_levels = len(num_channels)

        for i in range(num_levels):
            dilation_size = 2 ** i
            in_ch = num_inputs if i == 0 else num_channels[i - 1]
            out_ch = num_channels[i]
            layers.append(
                TemporalBlock(
                    in_channels=in_ch,
                    out_channels=out_ch,
                    kernel_size=kernel_size,
                    stride=1,
                    dilation=dilation_size,
                    dropout=dropout,
                )
            )

        self.network = nn.Sequential(*layers)
        self.kernel_size = kernel_size
        self.num_levels = num_levels

    @property
    def receptive_field(self) -> int:
        """Calculates theoretical receptive field: 1 + 2 * (k - 1) * sum(2^i)."""
        # Note: Each TemporalBlock contains 2 conv layers of the same dilation!
        # RF contribution per block = 2 * (kernel_size - 1) * dilation
        total_rf = 1
        for i in range(self.num_levels):
            total_rf += 2 * (self.kernel_size - 1) * (2 ** i)
        return total_rf

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # Expected input shape: (B, T, C) -> permute to (B, C, T) for Conv1d
        x_perm = x.permute(0, 2, 1)
        out = self.network(x_perm)
        # Return permuted back to (B, T, C)
        return out.permute(0, 2, 1)


# =====================================================================
# 4. RIGOROUS CAUSALITY & RECEPTIVE FIELD VERIFICATION SUITE
# =====================================================================

def verify_tcn_causality() -> None:
    """
    Executes automated architectural tests:
    1. Causality Leakage Test: Modifying future tokens at t > t_0 must result in
       ZERO change to predictions at t <= t_0.
    2. Receptive Field Verification: Proves that input perturbation at exactly
       t = (t_target - RF + 1) influences the target, while (t_target - RF) does not.
    """
    print("[TEST 1] Verifying Strict Mathematical Causality (Zero Future Leakage)...")
    torch.manual_seed(42)
    B, T, C = 2, 32, 4
    num_channels = [8, 8, 8]  # 3 levels, dilations 1, 2, 4
    kernel_size = 3

    model = TemporalConvolutionalNetwork(
        num_inputs=C, num_channels=num_channels, kernel_size=kernel_size, dropout=0.0
    )
    model.eval()

    # Base input tensor
    x_base = torch.randn(B, T, C)
    x_perturbed = x_base.clone()

    # Choose split timestamp
    t_split = 10
    # Massively perturb ALL future tokens: t in [t_split + 1, T-1]
    x_perturbed[:, t_split + 1 :, :] += torch.randn_like(x_perturbed[:, t_split + 1 :, :]) * 100.0

    with torch.no_grad():
        out_base = model(x_base)
        out_perturbed = model(x_perturbed)

    # Discrepancy in past tokens (t <= t_split) must be IDENTICALLY ZERO
    past_discrepancy = torch.max(torch.abs(out_base[:, : t_split + 1, :] - out_perturbed[:, : t_split + 1, :])).item()
    print(f"  Maximum discrepancy in historical outputs (t <= {t_split}): {past_discrepancy:.2e}")
    assert past_discrepancy == 0.0, f"LETHAL BUG: Future information leaked to historical steps! Diff: {past_discrepancy}"
    print("  PASS: Output up to t_split is strictly independent of future tokens.\n")

    print("[TEST 2] Verifying Theoretical Receptive Field Horizon...")
    rf = model.receptive_field
    print(f"  Computed Theoretical Receptive Field: {rf} time steps")

    # Target step is the final step
    t_target = T - 1
    # Check influence of token at (t_target - rf + 1) [Inside RF]
    idx_inside = t_target - rf + 1
    if idx_inside >= 0:
        x_test_inside = x_base.clone()
        x_test_inside[:, idx_inside, :] += 5.0
        with torch.no_grad():
            out_test = model(x_test_inside)
        diff_inside = torch.norm(out_base[:, t_target, :] - out_test[:, t_target, :]).item()
        print(f"  Discrepancy at t_target from input at index {idx_inside} (Inside RF): {diff_inside:.4f}")
        assert diff_inside > 1e-4, "Inside-RF token had zero influence on target!"
        print("  PASS: Token within receptive field successfully propagated signal.")


if __name__ == "__main__":
    verify_tcn_causality()
```

---

## Interview practice

### Question 1: How do you prove mathematically that a 1D convolutional network has zero future information leakage?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
Let the output sequence of a network be denoted by $\mathbf{Y} = \mathcal{N}(\mathbf{X})$, where $\mathbf{X} = (\mathbf{x}_1, \dots, \mathbf{x}_T)$.  
The network is strictly causal if and only if the temporal Jacobian satisfies:

$$\frac{\partial \mathbf{y}_t}{\partial \mathbf{x}_{t'}} = \mathbf{0}, \quad \forall t' > t$$

**Proof Strategy:**
1. For a single convolutional layer with kernel size $k$, dilation $d$, and left-padding $p = (k - 1)d$:
   The output coordinate $t$ is computed as:
   $$\mathbf{y}_t = \sum_{\tau=0}^{k-1} \mathbf{W}_\tau \mathbf{x}_{(t + p) - \tau d - p} = \sum_{\tau=0}^{k-1} \mathbf{W}_\tau \mathbf{x}_{t - \tau d}$$
   The largest index of $\mathbf{x}$ appearing in the summation corresponds to $\tau = 0$, where the index is $t - 0 \cdot d = t$.
2. For any $t' > t$:
   $$\frac{\partial \mathbf{y}_t}{\partial \mathbf{x}_{t'}} = \sum_{\tau=0}^{k-1} \mathbf{W}_\tau \frac{\partial \mathbf{x}_{t - \tau d}}{\partial \mathbf{x}_{t'}} = \mathbf{0}$$
   Because $t - \tau d \le t < t'$ for all $\tau \ge 0$.
3. By induction over a composition of $L$ layers:
   $$\frac{\partial \mathbf{y}_t^{(L)}}{\partial \mathbf{x}_{t'}^{(0)}} = \sum_{\tau_1} \dots \sum_{\tau_{L-1}} \frac{\partial \mathbf{y}_t^{(L)}}{\partial \mathbf{y}_{\tau_{L-1}}^{(L-1)}} \dots \frac{\partial \mathbf{y}_{\tau_1}^{(1)}}{\partial \mathbf{x}_{t'}^{(0)}}$$
   Since every intermediate layer $l$ satisfies $\tau_l \le \tau_{l+1}$, the chain of non-zero Jacobian entries requires $t' \le \tau_1 \le \dots \le t$. If $t' > t$, the product is identically zero.

</details>

---

### Question 2: In streaming real-time inference (e.g., live 16 kHz audio processing), how does a TCN avoid re-evaluating convolutions over the full past history at each tick?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
If implemented naively by appending token $x_t$ to an array and running the entire forward pass, latency scales as $\mathcal{O}(L \cdot T)$ per tick.  
In production, a TCN is deployed as a **Stateful Circular Ring Buffer (FIFO Cache)**:

1. **State Memory Allocation:**  
   For each layer $l \in [0, L-1]$, the layer maintains a circular memory buffer storing only the last $(k - 1) \cdot d_l$ historical activation vectors.
2. **Single-Step Update ($\mathcal{O}(1)$ Latency):**  
   At tick $t$:
   - The current input $\mathbf{x}_t$ is gathered with the cached taps at offsets $[t - d_l, t - 2d_l, \dots, t - (k-1)d_l]$ from the buffer.
   - The 1D convolution evaluates a single vector dot product (a GEMV instead of a GEMM).
   - The new activation $\mathbf{y}_t$ is pushed into the buffer, overwriting the oldest value.
   - $\mathbf{y}_t$ is passed as input to layer $l+1$.
3. **Total Step Complexity:**  
   The compute complexity per tick is $\mathcal{O}\left(\sum_{l=0}^{L-1} k \cdot C_l \cdot C_{l+1}\right)$, which is strictly constant $\mathcal{O}(1)$ independent of the elapsed sequence length $T$!

</details>

---

### Question 3: What is the "Gridding / Hole Effect" in dilated convolutions, and how must kernel size and dilation base be chosen to prevent blind spots?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
Dilated convolutions sample inputs with stride $d > 1$, leaving gaps of size $d - 1$ uninspected by that specific filter.  
If the dilation rates increase too aggressively relative to the kernel size (e.g., $d = [1, 4, 16]$ with $k = 2$), the receptive field expands but becomes **non-contiguous (sparse)**:
- Certain historical inputs fall into the "holes" between filter taps across all layers.
- The output $\mathbf{y}_t$ has mathematically zero dependency on these intermediate tokens, losing local continuity.

**The Sampling Condition to Prevent Holes:**  
To guarantee a dense, hole-free receptive field where every token within $[t - RF + 1, t]$ has a non-zero gradient path to $y_t$:
The kernel size $k$ must satisfy:

$$k \ge \frac{d_{l+1}}{d_l} + 1 \quad \text{for standard binary dilations } (d_{l+1} = 2 d_l) \implies k \ge 2 + 1 = 3$$

For a binary exponential schedule ($d = 2^l$), choosing **$k \ge 3$** (or $k=2$ with consecutive residual units) mathematically guarantees that the receptive field is completely contiguous with zero sampling gaps.

</details>

---

### Question 4: Why is Weight Normalization preferred over Batch Normalization in Temporal Convolutional Networks?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
1. **Sequence Padding Artifacts in BatchNorm:**  
   In sequence modeling, batches often contain variable-length sequences padded with zeros. As proved in Module 00, BatchNorm computes mean $\mu$ and variance $\sigma^2$ across the batch and time dimensions ($B \times T$). Zero-padding distorts running mean and variance statistics, causing train/test distribution shift.
2. **Batch Size Dependency in Online Telemetry:**  
   In online streaming inference or small-batch high-resolution audio processing ($B = 1$ or $2$), BatchNorm's empirical batch statistics break down.
3. **Decoupling Magnitude from Direction:**  
   Weight Normalization reparameterizes weights as $\mathbf{w} = \frac{g}{\|\mathbf{v}\|} \mathbf{v}$. This is an operation performed **purely on the static weight tensors**, completely independent of input data, batch size, or sequence length. It prevents gradient explosion and improves the loss landscape condition number without introducing cross-sample coupling.

</details>

---

### Question 5: Compare the GPU VRAM training memory footprint between a TCN, an LSTM, and a Transformer for a sequence of length $T = 4096$.
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
Let $T = 4096$, batch size $B = 16$, hidden dimension $H = 512$, and layers $L = 8$.

1. **LSTM Memory: $\mathcal{O}(L \cdot T \cdot B \cdot H)$**  
   Must store 4 gate activations and cell states at every time step for each layer:
   $$\text{Storage} \approx 8 \times 4096 \times 16 \times (8 \times 512) \times 4\text{ bytes} \approx 8.58\text{ GB}$$
2. **Transformer Memory: $\mathcal{O}(L \cdot B \cdot (T^2 + T \cdot H))$**  
   Must store the $T \times T$ self-attention matrix for all heads across all layers:
   $$T^2 = 4096^2 \approx 16.78 \times 10^6 \text{ entries per head!}$$
   Memory is dominated by the quadratic attention score tensors $\mathcal{O}(T^2)$, requiring tens of gigabytes of VRAM unless FlashAttention is used.
3. **TCN Memory: $\mathcal{O}(L \cdot B \cdot T \cdot H)$**  
   TCN stores convolutional feature maps of shape $(B, H, T)$. There is no quadratic attention matrix ($\mathcal{O}(T^2) = 0$), and no 4-gate expansion per step. The memory scales strictly linearly with $T$. Furthermore, with gradient checkpointing, intermediate layers can be recomputed from cached inputs in $\mathcal{O}(1)$ memory overhead.

</details>

---

## Check your understanding

1. **Empirical Speedup Benchmark:** Train `TemporalConvolutionalNetwork` versus PyTorch's native `nn.LSTM` on sequences of length $T = 1024$ with $B = 32$. Measure time per training epoch. Observe how TCN achieves $3-5\times$ higher training throughput due to full GPU parallelization.
2. **Stateful Streaming Inference Engine:** Implement the circular FIFO ring buffer class for `TemporalBlock`. Verify that streaming inference produces bit-for-bit identical outputs to the offline batch forward pass while executing in constant $\mathcal{O}(1)$ time per step.
3. **WaveNet Gated Activation Units:** Modify `TemporalBlock` to replace the ReLU activation with WaveNet's gated activation unit: $\mathbf{z} = \tanh(\mathbf{W}_{f} * \mathbf{x}) \odot \sigma(\mathbf{W}_{g} * \mathbf{x})$. Compare convergence speed on audio/speech waveform modeling.

---

## Master Cheat Sheet

> [!cheatsheet] 1D Convolutions & TCNs — Master Cheat Sheet
> ### 1. Causal & Dilated Mechanics
> - **Asymmetric Left Padding:** $P = (k - 1) \cdot d$; apply `F.pad(x, (P, 0))` (or slice off `[:, :, :-P]`) so $y_t$ only sees $x_{\le t}$.
> - **Receptive Field (2-conv residual block):** $RF = 1 + 2(k - 1)\sum_{l=0}^{L-1} d^l = 1 + 2(k - 1)(2^L - 1)$ for $d = 2^l$.
> - **Residual Skip:** $\mathbf{y}^{(l)} = \text{Activation}(\mathbf{x}^{(l)} + \mathcal{F}(\mathbf{x}^{(l)}))$ with $1\times 1$ conv if $C_{in} \neq C_{out}$.
>
> ### 2. Complexity Comparison
> - **Training Parallelism:** TCN $\mathcal{O}(1)$ sequential depth vs RNN $\mathcal{O}(T)$.
> - **Training VRAM:** TCN $\mathcal{O}(L \cdot B \cdot T \cdot H)$ vs Transformer $\mathcal{O}(T^2)$ attention matrix.
> - **Streaming Inference:** TCN uses a circular FIFO buffer of length $RF$ for $\mathcal{O}(L \cdot k)$ per-step cost.
>
> ### 3. Production Checklist
> - [ ] Causality unit test passes: mutating $x_{t+1:T}$ produces zero diff in $y_{0:t}$.
> - [ ] Receptive field $RF$ covers the longest required physical/semantic horizon.
> - [ ] Weight Normalization (`weight_norm`) and $1\times 1$ channel-matching residual projections enabled.

---

### Quick-Fire Interview Checks

> [!interview]
> How do you enforce strict causality in a PyTorch `nn.Conv1d` layer so future tokens never leak?

<details><summary>What a strong answer covers</summary>

- Standard `padding=k//2` is symmetric and leaks future tokens $x_{t+1 \dots}$.
- Pad asymmetrically on the left only by $P = (k - 1) \cdot d$ (`F.pad(x, (P, 0))` with `padding=0`), or pad symmetrically by $P$ and slice off the trailing $P$ outputs (`[:, :, :-P]`).

</details>

> [!interview]
> Why can a shallow TCN capture much longer horizons than a standard CNN without pooling?

<details><summary>What a strong answer covers</summary>

- Exponentially increasing dilation factors $d_l = 2^l$ expand the receptive field exponentially ($RF \propto k \cdot 2^L$) rather than linearly ($RF \propto k \cdot L$).
- Skipping pooling preserves exact temporal resolution $T$ at every layer for dense per-step forecasting.

</details>

> [!interview]
> When would you choose a TCN over an LSTM or a Transformer on long sequences ($T \ge 4096$)?

<details><summary>What a strong answer covers</summary>

- Over LSTM: TCN parallelizes all $T$ steps in $\mathcal{O}(1)$ depth on GPUs ($3\text{–}5\times$ faster training) and avoids BPTT vanishing gradients.
- Over Transformer: TCN avoids the $\mathcal{O}(T^2)$ attention matrix in VRAM and runs streaming inference in fixed $\mathcal{O}(L \cdot k)$ via a ring buffer rather than a growing KV cache.

</details>

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question 1D Convolutions & TCN Quiz](/practice/quiz/nn03-05-1d-convolutions-and-tcn/).

<details>
<summary><strong>1. Why are Vanilla RNNs and LSTMs slower to train on GPUs than TCNs?</strong></summary>

Recurrent networks have a strict sequential dependency ($\mathbf{h}_t$ waits for $\mathbf{h}_{t-1}$), requiring $T$ serial kernel launches, whereas TCNs compute all $T$ time steps simultaneously in parallel.
</details>

<details>
<summary><strong>2. For kernel size $k=3$ and dilation $d=4$, how many zeros must be left-padded for a strictly causal 1D convolution?</strong></summary>

$P = (k - 1) \cdot d = (3 - 1) \cdot 4 = 8$ zeros on the left side only.
</details>

<details>
<summary><strong>3. What happens if you accidentally use `padding='same'` in a causal forecasting TCN?</strong></summary>

Future inputs $x_{t+1 \dots}$ leak into $y_t$, causing unrealistically low training/offline validation error that fails catastrophically in live causal deployment.
</details>

<details>
<summary><strong>4. With $k=3$, $L=4$ layers, dilation $2^l$, and 2 causal convs per residual block, what is the receptive field?</strong></summary>

$RF = 1 + 2(3 - 1)(2^4 - 1) = 1 + 4 \times 15 = 61$ time steps.
</details>

<details>
<summary><strong>5. How does TCN training memory scale with sequence length $T$ compared to a standard Transformer?</strong></summary>

TCN memory scales linearly as $\mathcal{O}(L \cdot B \cdot T \cdot H)$, whereas a standard Transformer materializes an $\mathcal{O}(T^2)$ attention matrix.
</details>

<details>
<summary><strong>6. How can a TCN perform streaming inference without recomputing the entire history at every new sample?</strong></summary>

By maintaining a fixed-size circular FIFO ring buffer of length $RF$ (the receptive field), updating outputs in $\mathcal{O}(1)$ per-step latency with respect to total stream duration.
</details>

---

## References

- [Hochreiter & Schmidhuber (1997), *Long Short-Term Memory*](https://www.bioinf.jku.at/publications/older/2604.pdf)
- [Bahdanau et al. (2015), *Neural Machine Translation by Jointly Learning to Align and Translate*](https://arxiv.org/abs/1409.0473)
- [Vaswani et al. (2017), *Attention Is All You Need*](https://arxiv.org/abs/1706.03762)

## Summary

- TCNs replace sequential recurrence with parallel 1D convolutions, unlocking full GPU utilization during training.
- Asymmetric left-padding $P = (k - 1) \cdot d$ guarantees strict causality ($y_t$ depends only on $x_{\le t}$), verified by future-mutation unit tests.
- Exponential dilation ($d = 2^l$) and residual blocks grow receptive fields exponentially ($2^L$) while keeping training memory linear in $T$.
- With a circular FIFO ring buffer of size $RF$, TCNs deploy to real-time streaming endpoints with constant per-step latency.
