# Vision Transformers (ViT): Patch Embeddings and Self-Attention

<!-- hero: hld -->
> **Estimated Time:** ~25 min reading · 30–45 min hands-on · **Compute:** CPU-compatible (GPU optional for larger runs)

> [!sixty]
> 1. **ViT treats an image as a sequence of $P \times P$ patches.** A $224 \times 224$ RGB image with $P=16$ becomes $N = 196$ flattened patches of dim $768$, projected in one fused `Conv2d(3, D, kernel_size=P, stride=P)`.
> 2. **Positional embeddings break attention's permutation symmetry.** Without $\mathbf{E}_{\text{pos}}$, bidirectional self-attention treats patches as an unordered bag of tiles.
> 3. **Pre-LN stabilizes deep Vision Transformers.** Applying `LayerNorm` before Attention and MLP (`x + F(LN(x))`) preserves an unobstructed identity residual path.
> 4. **ViTs trade CNN inductive bias for global Layer-1 receptive fields.** Lacking built-in translation equivariance and 2D locality, ViTs need larger pretraining datasets or strong augmentation—but scale better with data.
> 5. **Resolution fine-tuning requires 2D bicubic positional interpolation.** Detach the `[CLS]` token first, reshape the $N$ patch embeddings into a 2D grid $(H_p, W_p)$, and bicubically interpolate to the new grid.
> **Prerequisites:** [Track 02: Convolutional Neural Networks & Vision](../../02-convolutional-neural-networks-and-vision/README.md), [Track 03: Attention Mechanisms and Transformers](../../03-recurrent-networks-and-sequence-models/README.md).  
> **Estimated Time:** 30–35 min reading · 20 min hands-on | **Hardware:** CPU-only for patchification and small-batch ViT forward passes; CUDA GPU recommended for full 224×224 training  
> **Target Audience:** Principal Computer Vision Engineers, Autonomous Perception Architects, and Deep Learning Infrastructure Engineers scaling visual foundation backbones.

This module is part of [Track 05: Graph Neural Networks & Vision Transformers](../README.md).

---

## Roadmap

For a decade, 2D spatial convolutions were considered indispensable for computer vision. Vision Transformers (ViT) proved that standard sequence Transformers can match or beat CNNs—provided you tokenize images cleanly and understand the inductive-bias and quadratic-attention trade-offs.

After this lecture you will be able to:
- Derive the ViT patchification pipeline, tensor shapes, and `Conv2d` fused patch-projection kernel.
- Implement Pre-LN Multi-Head Self-Attention and MLP blocks with `[CLS]` token aggregation.
- Compare CNNs vs. Vision Transformers across inductive bias, receptive fields, and $\mathcal{O}(N^2)$ scaling when halving patch size $P$.
- Interpolate 2D positional embeddings cleanly when fine-tuning at higher image resolutions.

> [!key]
> By flattening $P \times P$ patches into tokens and adding 2D positional embeddings, ViT replaces local convolutional inductive bias with global all-to-all self-attention from Layer 1.

## Why this matters

> [!model]
> Think of **ViT vs. a CNN** like **reading a whole storyboard grid on a wall vs. scanning with a magnifying glass**: a CNN slides a $3 \times 3$ magnifying glass locally and only sees the full scene after many layers, whereas ViT cuts the image into $16 \times 16$ puzzle tiles, numbers their positions, and lets every tile talk directly to every other tile in Layer 1.

For nearly a decade following AlexNet (2012), Convolutional Neural Networks (CNNs) were the undisputed sovereign architecture of computer vision. The foundational assumption was that the physical structure of images—spatial 2D locality and translation equivariance—demanded localized sliding kernels.

In 2020, Dosovitskiy et al. (*An Image is Worth 16x16 Words: Transformers for Image Recognition at Scale*, ICLR 2021) challenged this dogma with the **Vision Transformer (ViT)**. Instead of designing bespoke vision operators, they posed a radical hypothesis: *Can a standard Transformer encoder, designed entirely for 1D natural language token sequences, process images directly with minimal inductive bias?*

The core engineering obstacle was computational complexity: applying standard self-attention to raw pixels for a standard $224 \times 224$ image yields $N = 50,176$ tokens. Because self-attention scales as $\mathcal{O}(N^2)$, the attention matrix alone would require $50,176^2 \approx 2.52 \times 10^9$ elements—consuming over $10\text{ GB}$ of GPU memory per attention head for a single image before computing a single activation.

```
Pixel-Level Self-Attention (Catastrophic Quadratic Scaling):
  Image: 224 x 224 x 3
  Sequence Length N = 50,176 pixels
  Attention Matrix N x N = 2,517,635,076 elements
  DRAM Memory at FP32 = 10.07 GB per Head! (IMPOSSIBLE)

Patchified Self-Attention (ViT-Base 16x16 Formulation):
  Image: 224 x 224 x 3
  Patches: (224 / 16) x (224 / 16) = 14 x 14 = 196 patches
  Sequence Length N = 196 + 1 ([CLS]) = 197 tokens
  Attention Matrix N x N = 38,809 elements
  DRAM Memory at FP32 = 155.2 KB per Head (HIGHLY OPTIMAL)
```

ViT solved this via **Patchification**: the image is sliced into non-overlapping $16 \times 16$ spatial patches, flattened into 1D vectors, and projected linearly into an embedding space $\mathbb{R}^D$. With $N = 196$ tokens, standard multi-head self-attention executes at blistering hardware throughput on modern GPUs.

Today, Vision Transformers and their hierarchical descendants (Swin, EVA, DINOv2) form the visual backbones of modern multi-modal foundational systems: CLIP, GPT-4V, Autonomous Driving Perception, and Medical Imaging Diagnostics.

## How it works

Trace one ViT-Base patch-embedding and attention pass on a single $224 \times 224$ RGB image with patch size $P = 16$ and hidden dimension $D = 768$:

```text
Image: (1, 3, 224, 224)
  ──[ Conv2d(3, 768, k=16, s=16) ]──▶ (1, 768, 14, 14)
  ──[ Flatten + Transpose ]─────────▶ Patches: (1, 196, 768)
  ──[ Prepend [CLS] + E_pos ]───────▶ Z_0: (1, 197, 768)
  ──[ Pre-LN MHSA (197 x 197 attn) ]▶ Z_L: (1, 197, 768) ──[ Slice z_L[:, 0] ]──▶ Logits: (1, C)
```

1. **Patch count:** $N = \frac{224}{16} \times \frac{224}{16} = 14 \times 14 = 196$ patches, each with $16 \times 16 \times 3 = 768$ raw pixel values.
2. **Sequence length with `[CLS]`:** $196 + 1 = 197$ tokens, giving a $197 \times 197 = 38{,}809$-entry attention matrix per head ($155.2\text{ KB}$ in FP32 vs. $10.07\text{ GB}$ for pixel-level attention).
3. **Halving patch size ($P=16 \to P=8$):** Patch count quadruples to $N = 28 \times 28 = 784$, and self-attention memory/FLOPs jump by $4^2 = 16\times$!

**Predict before you slide:** In the lab below, halve the patch size $P$ and predict how fast the attention matrix token count $N^2$ grows before you move the slider.

<!-- play: nn-gnn-vit-lab -->

---

## 1. ViT Mathematical Architecture & The Patch Embedding Pipeline

**Step 1: Patchify the image and project each patch**

```mermaid
flowchart TD
    Image["Image x in R^(H x W x C)"] --> Patches["N non-overlapping patches, each P^2 * C"]
    Patches --> Projection["Linear projection E in R^((P^2*C) x D)"]
    Projection --> Tokens["Patch tokens z_p in R^(N x D)"]
```

**Step 2: Add the class token and position embeddings**

```mermaid
flowchart TD
    CLS["Learnable x_class in R^(1 x D)"] --> Concat["[x_class || z_p] in R^((N+1) x D)"]
    Tokens["Patch tokens z_p in R^(N x D)"] --> Concat
    Concat --> Position["Add E_pos in R^((N+1) x D)"]
    Position --> Z0["z_0 in R^((N+1) x D)"]
```

**Step 3: Apply pre-normalized self-attention**

```mermaid
flowchart TD
    Z0["Input sequence z_0"] --> LN1["LayerNorm"]
    LN1 --> MHSA["Multi-head self-attention"]
    MHSA --> Res1["Residual add"]
    Res1 --> AttnOut["Attention sublayer output"]
```

**Step 4: Apply the MLP sublayer and repeat L blocks**

```mermaid
flowchart TD
    AttnOut["Attention sublayer output"] --> LN2["LayerNorm"]
    LN2 --> MLP["MLP with GELU"]
    MLP --> Res2["Residual add"]
    Res2 --> ZL["Final sequence z_L after L blocks"]
```

**Step 5: Read out the class prediction**

```mermaid
flowchart TD
    ZL["Final sequence z_L"] --> CLSState["First token z_L^0"]
    CLSState --> LN["LayerNorm"]
    LN --> Head["Linear classifier R^D -> R^K"]
    Head --> Prediction["Class probabilities y_hat"]
```

### 1.1 The Patchification Operator

Let $\mathbf{x} \in \mathbb{R}^{H \times W \times C}$ be an input image tensor, where $(H, W)$ is the spatial resolution and $C$ is the number of color channels (e.g., $C = 3$). 

Let $P \times P$ denote the spatial resolution of each patch (typically $P = 16$ or $P = 14$). The total number of resulting patches $N$ is:

$$N = \frac{H \cdot W}{P^2}$$

The image is reshaped into a sequence of flattened 2D patches $\mathbf{x}_p \in \mathbb{R}^{N \times (P^2 \cdot C)}$, where row $i$ represents the vectorized pixel intensities of the $i$-th patch:

$$\mathbf{x}_p^{(i)} = \text{vec}\left( \mathbf{x}\left[ r \cdot P : (r+1) \cdot P, \; c \cdot P : (c+1) \cdot P, \; : \right] \right)$$

where $r \in \{0, \dots, H/P - 1\}$ and $c \in \{0, \dots, W/P - 1\}$ index the 2D grid coordinates.

### 1.2 Linear Projection & The Conv2d Equivalence

Each flattened patch $\mathbf{x}_p^{(i)} \in \mathbb{R}^{P^2 \cdot C}$ is linearly projected into the model's hidden dimension $D$ via a learnable projection matrix $\mathbf{E} \in \mathbb{R}^{(P^2 \cdot C) \times D}$:

$$\mathbf{z}_p^{(i)} = \mathbf{x}_p^{(i)} \mathbf{E} \in \mathbb{R}^D$$

#### Hardware Optimization: The Conv2d Formulation
In software implementations (PyTorch, JAX), explicitly slicing and unrolling patches into memory is an inefficient memory copy. 

Instead, notice that extracting non-overlapping patches of size $P \times P$ and computing a dense matrix multiplication with $\mathbf{E}$ is **mathematically identical to a standard 2D Convolution** with:
- `in_channels` = $C$
- `out_channels` = $D$
- `kernel_size` = $(P, P)$
- `stride` = $(P, P)$
- `padding` = 0

$$\mathbf{Z}_{\text{conv}} = \text{Conv2d}(\mathbf{x}, \, \text{weight}=\mathbf{W}_{\text{conv}}, \, \text{stride}=P, \, \text{kernel\_size}=P)$$

where the convolutional filter weights $\mathbf{W}_{\text{conv}} \in \mathbb{R}^{D \times C \times P \times P}$ correspond exactly to the reshaped projection matrix $\mathbf{E}^T$. 

The output spatial feature map has shape $\left(D, \frac{H}{P}, \frac{W}{P}\right)$, which is flattened along spatial dimensions into $(D, N)$ and transposed to $(N, D)$ with zero redundant memory allocations.

### 1.3 The Learnable `[CLS]` Token

Unlike CNNs where spatial features are pooled across the entire final feature map ($\text{GlobalAvgPool2d}$), Transformers process an unordered set of tokens. 

To aggregate global visual semantics for classification without arbitrarily favoring any single spatial patch, ViT prepends a **learnable classification token** $\mathbf{x}_{\text{class}} \in \mathbb{R}^{1 \times D}$ to the patch sequence (identical to BERT's `[CLS]` token):

$$\mathbf{Z}_0 = \left[ \mathbf{x}_{\text{class}} \;\|\; \mathbf{x}_p^{(1)} \mathbf{E} \;\|\; \mathbf{x}_p^{(2)} \mathbf{E} \;\|\; \dots \;\|\; \mathbf{x}_p^{(N)} \mathbf{E} \right] \in \mathbb{R}^{(N + 1) \times D}$$

Throughout all $L$ Transformer layers, $\mathbf{x}_{\text{class}}$ participates in bidirectional self-attention with all spatial patch tokens, dynamically absorbing visual context across the entire image. The final state $\mathbf{z}_L^0$ serves as the global image representation fed into the classification head.

### 1.4 Learnable 1D Position Embeddings

Because standard self-attention is strictly **permutation invariant**, a Transformer treats an image whose patches are randomly shuffled across the canvas with the exact same mathematical indifference as a coherent photograph.

To inject spatial awareness, a 1D learnable position embedding tensor $\mathbf{E}_{\text{pos}} \in \mathbb{R}^{(N + 1) \times D}$ is added element-wise to the input tokens:

$$\mathbf{z}_0 = \mathbf{Z}_0 + \mathbf{E}_{\text{pos}}$$

#### Why 1D Learnable Embeddings Over Fixed 2D Sinusoids?
Dosovitskiy et al. evaluated:
1. 1D learnable position embeddings (ordered $1$ to $N+1$).
2. 2D learnable position embeddings (explicit $(X, Y)$ coordinate embeddings concatenated).
3. Relative position embeddings.

Empirically, 1D learnable embeddings perform identically to 2D embeddings. During pretraining, the model automatically learns the 2D topology: visual cosine similarity heatmaps of $\mathbf{E}_{\text{pos}}$ reveal that each patch embedding naturally develops highest affinity with its horizontal, vertical, and diagonal spatial neighbors on the 2D grid.

---

## 2. The Transformer Encoder Block & Pre-LayerNorm

The token sequence $\mathbf{z}_0 \in \mathbb{R}^{(N + 1) \times D}$ passes through $L$ identical Transformer encoder blocks. 

Modern ViT architectures utilize the **Pre-LayerNorm (Pre-LN)** configuration (He et al., Xiong et al.), where Layer Normalization is applied *before* the Multi-Head Self-Attention (MHSA) and MLP blocks, rather than after (Post-LN). Pre-LN stabilizes gradient flow and eliminates the need for delicate learning rate warmups.

$$\mathbf{z}'_l = \text{MHSA}\left( \text{LayerNorm}(\mathbf{z}_{l-1}) \right) + \mathbf{z}_{l-1}$$

$$\mathbf{z}_l = \text{MLP}\left( \text{LayerNorm}(\mathbf{z}'_l) \right) + \mathbf{z}'_l$$

where $l \in \{1, 2, \dots, L\}$.

```
Pre-LN Transformer Block Architecture:
        z_(l-1) ------------------------+ (Residual Add)
           |                            |
       LayerNorm                        |
           |                            |
    Multi-Head Attention                |
           |                            |
         Dropout                        |
           v                            v
          (+) <-------------------------+
           |
         z'_l --------------------------+ (Residual Add)
           |                            |
       LayerNorm                        |
           |                            |
       MLP Block (Linear -> GELU -> Linear)
           |                            |
         Dropout                        |
           v                            v
          (+) <-------------------------+
           |
          z_l
```

### 2.1 Multi-Head Self-Attention (MHSA)

Given normalized input $\mathbf{X} \in \mathbb{R}^{(N + 1) \times D}$, each attention head $k \in \{1, \dots, h\}$ computes Query, Key, and Value projections using head dimension $d_k = D / h$:

$$\mathbf{Q}_k = \mathbf{X} \mathbf{W}_k^Q, \quad \mathbf{K}_k = \mathbf{X} \mathbf{W}_k^K, \quad \mathbf{V}_k = \mathbf{X} \mathbf{W}_k^V$$

where $\mathbf{W}_k^Q, \mathbf{W}_k^K, \mathbf{W}_k^V \in \mathbb{R}^{D \times d_k}$.

The scaled dot-product attention for head $k$ is:

$$\mathbf{A}_k = \text{Softmax}\left( \frac{\mathbf{Q}_k \mathbf{K}_k^T}{\sqrt{d_k}} \right) \in \mathbb{R}^{(N+1) \times (N+1)}$$

$$\text{head}_k = \mathbf{A}_k \mathbf{V}_k \in \mathbb{R}^{(N+1) \times d_k}$$

The heads are concatenated and projected through output matrix $\mathbf{W}^O \in \mathbb{R}^{D \times D}$:

$$\text{MHSA}(\mathbf{X}) = \left[ \text{head}_1 \;\|\; \text{head}_2 \;\|\; \dots \;\|\; \text{head}_h \right] \mathbf{W}^O$$

### 2.2 The MLP Block
The feedforward network consists of two linear transformations with a **GELU (Gaussian Error Linear Unit)** activation in between, typically expanding hidden dimension by an expansion ratio of $4\times$ ($D_{\text{mlp}} = 4D$):

$$\text{MLP}(\mathbf{Y}) = \text{GELU}(\mathbf{Y} \mathbf{W}_1 + \mathbf{b}_1) \mathbf{W}_2 + \mathbf{b}_2$$

---

## 3. Inductive Bias Comparison: CNNs vs. Vision Transformers

The defining architectural dichotomy between CNNs and ViTs lies in the presence or absence of **hard-coded inductive biases**:

| Dimension | Convolutional Neural Network (CNN) | Vision Transformer (ViT) |
| :--- | :--- | :--- |
| **Locality Bias** | **Strictly enforced:** Kernels only operate on local $3 \times 3$ or $5 \times 5$ neighborhoods. | **Zero locality:** Any patch can attend to any other patch across the entire image at Layer 1. |
| **Translation Equivariance** | **Hard-coded:** Weight sharing across spatial coordinates guarantees $f(T_x(I)) = T_x(f(I))$. | **Must be learned:** Shifting an image alters patch-to-position matches; model must learn translation symmetries from data. |
| **Receptive Field Growth** | Grows **linearly** with depth: $\mathcal{O}(L \cdot K)$. Effective receptive field expands slowly. | **Global receptive field** immediately from Layer 1. |
| **Data Efficiency** | **High:** Superior sample efficiency on small datasets (e.g., ImageNet-1K with 1.2M images) due to strong structural constraints. | **Low:** Overfits easily on small datasets; requires massive pretraining (ImageNet-21k, JFT-300M) or heavy data augmentation (Mixup, CutMix, RandAugment). |
| **Scaling Horizon** | Performance saturates as compute and data scale to hundreds of millions of images. | **Power-law scaling:** Accuracy continues to scale monotonically with compute and dataset size without saturating. |

```
Effective Receptive Field Comparison:
CNN (Early Layers):                     ViT (Layer 1 Attention):
[ . . . . . . . ]                       [* . . . . . * *]
[ . . * * * . . ]                       [. * . . * . . .]
[ . . * C * . . ] (Local 3x3 support)   [. . * C . . * .] (Global Sparse &
[ . . * * * . . ]                       [* . . . * . . *]  Long-Range Connections)
[ . . . . . . . ]                       [. . * . . . * .]
```

---

## 4. Fine-Tuning at Higher Resolution & 2D Positional Interpolation

In production vision pipelines, models are commonly pretrained on standard resolutions (e.g., $224 \times 224$ with $N = 14 \times 14 = 196$ patches) and fine-tuned on higher resolutions (e.g., $384 \times 384$ or $448 \times 448$) to capture fine-grained visual details.

However, changing image resolution from $224 \times 224$ to $384 \times 384$ while keeping patch size $P = 16$ fixed alters the sequence length:

$$N_{\text{new}} = \left( \frac{384}{16} \right) \times \left( \frac{384}{16} \right) = 24 \times 24 = 576 \text{ patches}$$

The pretrained position embedding tensor $\mathbf{E}_{\text{pos}} \in \mathbb{R}^{197 \times D}$ has a shape mismatch: it cannot be added to a sequence of $577$ tokens!

### 4.1 Bicubic 2D Positional Interpolation Algorithm

To resolve this without re-training from scratch, ViT applies **2D Bicubic Interpolation** to the position embeddings:
1. Separate the `[CLS]` position embedding $\mathbf{E}_{\text{pos}}^0 \in \mathbb{R}^{1 \times D}$ from the spatial patch embeddings $\mathbf{E}_{\text{pos}}^{1:} \in \mathbb{R}^{N \times D}$.
2. Reshape the $N$ spatial embeddings into a 2D grid:
   $$\mathbf{E}_{\text{pos}}^{\text{grid}} \in \mathbb{R}^{1 \times D \times H_{\text{orig}} \times W_{\text{orig}}}, \quad \text{where } H_{\text{orig}} = W_{\text{orig}} = \sqrt{N} = 14$$
3. Perform continuous 2D bicubic interpolation to upsample the grid from $(H_{\text{orig}}, W_{\text{orig}})$ to the new target grid resolution $(H_{\text{new}}, W_{\text{new}}) = (24, 24)$:
   $$\tilde{\mathbf{E}}_{\text{pos}}^{\text{grid}} = \text{BicubicInterpolate}\left( \mathbf{E}_{\text{pos}}^{\text{grid}}, \; \text{size}=(H_{\text{new}}, W_{\text{new}}), \; \text{align\_corners}=\text{False} \right)$$
4. Flatten the interpolated grid back into a 2D sequence: $\tilde{\mathbf{E}}_{\text{pos}}^{\text{spatial}} \in \mathbb{R}^{N_{\text{new}} \times D}$.
5. Re-attach the unmodified `[CLS]` embedding:
   $$\mathbf{E}_{\text{pos}}^{\text{fine-tune}} = \left[ \mathbf{E}_{\text{pos}}^0 \;\|\; \tilde{\mathbf{E}}_{\text{pos}}^{\text{spatial}} \right] \in \mathbb{R}^{(N_{\text{new}} + 1) \times D}$$

---

## 5. Constructed Engineering Scenario

### The \$2.15M Autonomous Driving Vision Pipeline Outage

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

```
================================================================================
CONSTRUCTED ENGINEERING SCENARIO: #AUTO-AV-3091
SEVERITY: P1 (Safety-Critical Autonomous Perception Failure)
SYSTEM: Edge Perception Multi-Camera Object Detection Stack (NeuroDrive-ViT)
DATE: November 04, 2024
FINANCIAL LOSS: $2,150,000 in emergency fleet grounding and regulatory audits
================================================================================
```

#### Incident Timeline
- **T-00:00 (Nov 04, 03:00 UTC):** Over-the-air (OTA) deployment of perception update `v6.2.0` commences across an autonomous taxi fleet operating in Phoenix and San Francisco. The update replaces a legacy RegNet CNN backbone with a fine-tuned Vision Transformer (ViT-B/16).
- **T+03:30 (Nov 04, 06:30 UTC):** Morning commuter rush begins. Dense coastal fog rolls into San Francisco corridors.
- **T+03:45 (Nov 04, 06:45 UTC):** 14 autonomous vehicles execute emergency "phantom braking" stops in the middle of active highways, detecting non-existent pedestrian obstacles in empty lanes. Three low-speed rear-end collisions occur.
- **T+04:10 (Nov 04, 07:10 UTC):** Fleet operations issues an emergency safety freeze; all 420 active vehicles are ordered to pull over and disengage autonomous mode.

**Step 1: Introduce padding artifacts at preprocessing**

```mermaid
sequenceDiagram
    participant Camera as Camera
    participant Pre as Preprocessor
    participant ViT as ViT-B/16

    Camera->>Pre: Stream 16:9 4K frame
    Pre->>Pre: Zero-pad and resize to 384x384
    Note over Pre: Distorts ratio. Adds black top and bottom letterbox
    Pre->>ViT: Send 384x384 tensor with 24x24 patches
    Note over ViT: Hard edges create high-frequency Fourier artifacts. Self-attention couples fog noise to the boundary
```

**Step 2: Trace the corrupted tokens to false braking**

```mermaid
sequenceDiagram
    participant ViT as ViT-B/16
    participant Head as 3D bounding-box head
    participant Brake as Vehicle controller

    ViT->>Head: Latent embeddings contain corrupted boundary tokens
    Head-->>Brake: Pedestrian at 12m with confidence 0.96
    Brake->>Brake: Emergency deceleration at -8.2 m/s^2
    Note over Brake: Phantom collision on an empty highway
```

#### Root Cause Analysis
1. **Aspect Ratio Distortion and Letterbox Boundary Discontinuity:**  
   The vehicle cameras recorded at $16:9$ aspect ratio ($3840 \times 2160$). The preprocessing pipeline resized frames to $384 \times 384$ by zero-padding (letterboxing) the top and bottom borders with solid black pixels ($[0, 0, 0]$).
2. **Patch Discontinuity & High-Frequency Fourier Spike:**  
   In a CNN, zero-padding introduces localized edge boundaries that are smoothed by convolutional receptive fields. In ViT, patches that straddled the boundary between low-contrast fog and solid black zero-padding produced extreme outlier token norms ($12\times$ higher than natural patches).
3. **Global Attention Coupling:**  
   Because ViT self-attention is global, the `[CLS]` token attended disproportionately ($> 68\%$ of attention mass) to the artificial letterbox boundary tokens. In the presence of foggy sensor noise, the combination of boundary gradients and diffuse lighting triggered hallucinated high-confidence obstacle classifications.

#### Architecture Remediation
- Eliminated letterbox zero-padding: Replaced resize-with-pad with **aspect-ratio preserving bilinear center crop and adaptive patch packing**.
- Added **Patch Dropping & Contrastive Masking** during training: introduced synthetic boundary discontinuities and foggy noise augmentations to ensure attention heads ignore artificial borders.
- Replaced the single global `[CLS]` readout with **Masked Multi-Head Region Pooling (RoI-Align on Patch Grids)**, preventing peripheral boundary artifacts from contaminating central road predictions.

---

## Build it step by step

Below is a complete, production-grade PyTorch implementation of the Vision Transformer (ViT-B/16 architecture) from scratch. It includes:
1. Both `Conv2d` and `unfold/Linear` patch projection engines.
2. Complete Pre-LN Multi-Head Self-Attention (MHSA) and MLP blocks.
3. Learnable `[CLS]` token and 1D position embeddings.
4. Production-grade **2D Bicubic Positional Embedding Interpolation** engine for dynamic multi-resolution inference.

```python
"""
Production-Grade Vision Transformer (ViT) Implementation from Scratch in PyTorch.
Features Dual Patch Embeddings, Pre-LN Blocks, and 2D Bicubic Positional Interpolation.
Zero dependencies on torchvision or timm.
"""

import math
from typing import Tuple, Optional
import torch
import torch.nn as nn
import torch.nn.functional as F


# ============================================================================
# 1. Patch Embedding Layer (Conv2d & Unfold Formulations)
# ============================================================================

class PatchEmbedding(nn.Module):
    """
    Slices an image into non-overlapping P x P patches and linearly projects to dimension D.
    Supports both Conv2d and explicit Unfold formulations.
    """
    def __init__(
        self,
        img_size: int = 224,
        patch_size: int = 16,
        in_channels: int = 3,
        embed_dim: int = 768,
        use_conv: bool = True
    ) -> None:
        super().__init__()
        assert img_size % patch_size == 0, f"img_size {img_size} must be divisible by patch_size {patch_size}"
        self.img_size = img_size
        self.patch_size = patch_size
        self.grid_size = (img_size // patch_size, img_size // patch_size)
        self.num_patches = self.grid_size[0] * self.grid_size[1]
        self.embed_dim = embed_dim
        self.use_conv = use_conv

        if self.use_conv:
            # Optimal hardware path: Conv2d with kernel_size = stride = patch_size
            self.proj = nn.Conv2d(
                in_channels=in_channels,
                out_channels=embed_dim,
                kernel_size=patch_size,
                stride=patch_size,
                bias=True
            )
        else:
            # Explicit Unfold path for educational transparency
            self.patch_dim = patch_size * patch_size * in_channels
            self.proj_linear = nn.Linear(self.patch_dim, embed_dim)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """
        Args:
            x: Input image tensor (B, C, H, W).
        Returns:
            Patch tokens of shape (B, num_patches, embed_dim).
        """
        B, C, H, W = x.shape
        assert H == self.img_size and W == self.img_size, \
            f"Input size ({H}, {W}) does not match expected ({self.img_size}, {self.img_size})"
        
        if self.use_conv:
            # (B, C, H, W) -> (B, embed_dim, grid_h, grid_w)
            feat = self.proj(x)
            # Flatten spatial dimensions: (B, embed_dim, num_patches) -> (B, num_patches, embed_dim)
            tokens = feat.flatten(2).transpose(1, 2)
        else:
            # Unfold: (B, C, H, W) -> (B, patch_dim, num_patches)
            patches = F.unfold(x, kernel_size=self.patch_size, stride=self.patch_size)
            tokens = self.proj_linear(patches.transpose(1, 2))
            
        return tokens


# ============================================================================
# 2. Pre-LN Multi-Head Self-Attention and Transformer Block
# ============================================================================

class ViTSelfAttention(nn.Module):
    """
    Multi-Head Self-Attention (MHSA) with head splitting and scaled dot-product.
    """
    def __init__(self, embed_dim: int = 768, num_heads: int = 12, qkv_bias: bool = True, attn_drop: float = 0.0) -> None:
        super().__init__()
        assert embed_dim % num_heads == 0, f"embed_dim {embed_dim} must be divisible by num_heads {num_heads}"
        self.embed_dim = embed_dim
        self.num_heads = num_heads
        self.head_dim = embed_dim // num_heads
        self.scale = 1.0 / math.sqrt(self.head_dim)

        # Fused QKV linear projection
        self.qkv = nn.Linear(embed_dim, embed_dim * 3, bias=qkv_bias)
        self.attn_drop = nn.Dropout(attn_drop)
        self.proj = nn.Linear(embed_dim, embed_dim)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        B, N, C = x.shape
        # Compute QKV: (B, N, 3 * embed_dim) -> (B, N, 3, num_heads, head_dim)
        qkv = self.qkv(x).reshape(B, N, 3, self.num_heads, self.head_dim).permute(2, 0, 3, 1, 4)
        q, k, v = qkv[0], qkv[1], qkv[2] # Each has shape (B, num_heads, N, head_dim)

        # Scaled dot-product attention
        attn_scores = (q @ k.transpose(-2, -1)) * self.scale # (B, num_heads, N, N)
        attn_probs = F.softmax(attn_scores, dim=-1)
        attn_probs = self.attn_drop(attn_probs)

        # Context aggregation
        out = (attn_probs @ v).transpose(1, 2).reshape(B, N, C) # (B, N, embed_dim)
        out = self.proj(out)
        return out


class ViTMLP(nn.Module):
    """Feed-forward network with GELU activation."""
    def __init__(self, in_features: int, hidden_features: int, drop: float = 0.0) -> None:
        super().__init__()
        self.fc1 = nn.Linear(in_features, hidden_features)
        self.act = nn.GELU()
        self.fc2 = nn.Linear(hidden_features, in_features)
        self.drop = nn.Dropout(drop)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = self.act(self.fc1(x))
        x = self.drop(x)
        x = self.fc2(x)
        x = self.drop(x)
        return x


class TransformerEncoderBlock(nn.Module):
    """
    Standard Pre-LayerNorm Transformer Block:
    x = x + MHSA(LayerNorm(x))
    x = x + MLP(LayerNorm(x))
    """
    def __init__(self, embed_dim: int = 768, num_heads: int = 12, mlp_ratio: float = 4.0, drop: float = 0.0) -> None:
        super().__init__()
        self.norm1 = nn.LayerNorm(embed_dim, eps=1e-6)
        self.attn = ViTSelfAttention(embed_dim, num_heads=num_heads, attn_drop=drop)
        self.norm2 = nn.LayerNorm(embed_dim, eps=1e-6)
        self.mlp = ViTMLP(embed_dim, int(embed_dim * mlp_ratio), drop=drop)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = x + self.attn(self.norm1(x))
        x = x + self.mlp(self.norm2(x))
        return x


# ============================================================================
# 3. 2D Positional Embedding Bicubic Interpolation Engine
# ============================================================================

def interpolate_pos_embeddings(
    pos_embed: torch.Tensor,
    target_grid_size: Tuple[int, int]
) -> torch.Tensor:
    """
    Interpolates 2D spatial position embeddings when evaluating on higher resolutions.
    
    Args:
        pos_embed: Tensor of shape (1, N + 1, D) where index 0 is [CLS].
        target_grid_size: Tuple (new_H, new_W) representing target patch grid.
    Returns:
        Interpolated tensor of shape (1, new_N + 1, D).
    """
    cls_token = pos_embed[:, :1, :]
    spatial_pos = pos_embed[:, 1:, :] # (1, N, D)
    
    dim = pos_embed.shape[-1]
    orig_n = spatial_pos.shape[1]
    orig_size = int(math.sqrt(orig_n))
    assert orig_size * orig_size == orig_n, "Original spatial embeddings must form a square grid!"
    
    # Reshape to 2D image grid: (1, D, orig_H, orig_W)
    spatial_grid = spatial_pos.transpose(1, 2).reshape(1, dim, orig_size, orig_size)
    
    # 2D Bicubic interpolation
    interpolated_grid = F.interpolate(
        spatial_grid,
        size=target_grid_size,
        mode="bicubic",
        align_corners=False
    )
    
    # Flatten back: (1, D, new_H, new_W) -> (1, new_H * new_W, D)
    new_spatial_pos = interpolated_grid.flatten(2).transpose(1, 2)
    
    # Re-attach [CLS] token
    new_pos_embed = torch.cat([cls_token, new_spatial_pos], dim=1)
    return new_pos_embed


# ============================================================================
# 4. Full Vision Transformer Classifier (ViT)
# ============================================================================

class VisionTransformer(nn.Module):
    """
    Complete ViT Architecture from scratch.
    """
    def __init__(
        self,
        img_size: int = 224,
        patch_size: int = 16,
        in_channels: int = 3,
        num_classes: int = 1000,
        embed_dim: int = 768,
        depth: int = 12,
        num_heads: int = 12,
        mlp_ratio: float = 4.0,
        drop_rate: float = 0.0
    ) -> None:
        super().__init__()
        self.img_size = img_size
        self.patch_size = patch_size
        self.embed_dim = embed_dim
        
        # 1. Patch Embedding
        self.patch_embed = PatchEmbedding(
            img_size=img_size,
            patch_size=patch_size,
            in_channels=in_channels,
            embed_dim=embed_dim,
            use_conv=True
        )
        num_patches = self.patch_embed.num_patches
        
        # 2. Learnable [CLS] token and 1D Position Embeddings
        self.cls_token = nn.Parameter(torch.zeros(1, 1, embed_dim))
        self.pos_embed = nn.Parameter(torch.zeros(1, num_patches + 1, embed_dim))
        self.pos_drop = nn.Dropout(p=drop_rate)
        
        # 3. Stacked Transformer Blocks
        self.blocks = nn.ModuleList([
            TransformerEncoderBlock(embed_dim, num_heads, mlp_ratio, drop=drop_rate)
            for _ in range(depth)
        ])
        
        # 4. Readout Classification Head
        self.norm = nn.LayerNorm(embed_dim, eps=1e-6)
        self.head = nn.Linear(embed_dim, num_classes)
        
        self.reset_parameters()

    def reset_parameters(self) -> None:
        nn.init.trunc_normal_(self.pos_embed, std=0.02)
        nn.init.trunc_normal_(self.cls_token, std=0.02)
        nn.init.trunc_normal_(self.head.weight, std=0.02)
        nn.init.zeros_(self.head.bias)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        B = x.shape[0]
        
        # 1. Patchify: (B, N, D)
        tokens = self.patch_embed(x)
        
        # 2. Prepend [CLS] token: (B, N+1, D)
        cls_tokens = self.cls_token.expand(B, -1, -1)
        tokens = torch.cat([cls_tokens, tokens], dim=1)
        
        # 3. Add position embeddings
        tokens = tokens + self.pos_embed
        tokens = self.pos_drop(tokens)
        
        # 4. Forward through Transformer Encoder blocks
        for block in self.blocks:
            tokens = block(tokens)
            
        # 5. Extract [CLS] representation (index 0)
        cls_out = self.norm(tokens[:, 0])
        
        # 6. Final linear classification
        logits = self.head(cls_out)
        return logits


# ============================================================================
# Verification Suite
# ============================================================================

def run_vit_verification() -> None:
    print("[*] Commencing Vision Transformer (ViT) Verification Suite...")
    torch.manual_seed(42)
    
    # 1. Instantiate ViT-Tiny model (embed_dim=192, 4 layers, 3 heads)
    model = VisionTransformer(
        img_size=224,
        patch_size=16,
        in_channels=3,
        num_classes=10,
        embed_dim=192,
        depth=4,
        num_heads=3
    )
    model.eval()
    
    # 2. Forward pass with standard 224x224 batch
    dummy_img = torch.randn(2, 3, 224, 224)
    with torch.no_grad():
        out = model(dummy_img)
        assert out.shape == (2, 10), f"Expected shape (2, 10), got {out.shape}"
        assert not torch.isnan(out).any(), "NaN found in ViT forward pass!"
        print(f"[+] PASS: ViT standard forward pass verified. Output logits shape: {out.shape}")
        
    # 3. Test PatchEmbedding Conv2d vs Unfold Equivalence
    patch_conv = PatchEmbedding(img_size=224, patch_size=16, in_channels=3, embed_dim=192, use_conv=True)
    patch_unfold = PatchEmbedding(img_size=224, patch_size=16, in_channels=3, embed_dim=192, use_conv=False)
    
    # Copy weights from conv to linear to verify mathematical identity
    with torch.no_grad():
        # Conv weight: (embed_dim, in_channels, P, P) -> reshape to (embed_dim, P*P*in_channels)
        patch_unfold.proj_linear.weight.copy_(patch_conv.proj.weight.reshape(192, -1))
        patch_unfold.proj_linear.bias.copy_(patch_conv.proj.bias)
        
        out_conv = patch_conv(dummy_img)
        out_unfold = patch_unfold(dummy_img)
        diff = torch.max(torch.abs(out_conv - out_unfold)).item()
        assert diff < 1e-5, f"Conv2d and Unfold implementations diverge! Diff: {diff}"
        print(f"[+] PASS: Mathematical equivalence between Conv2d and Unfold proven (Diff: {diff:.2e}).")
        
    # 4. Test 2D Positional Embedding Bicubic Interpolation
    print("\n--- Testing 2D Bicubic Positional Interpolation ---")
    orig_pos = model.pos_embed # Shape: (1, 197, 192)
    new_grid = (24, 24) # Corresponds to 384x384 image with 16x16 patches -> 576 patches
    interpolated_pos = interpolate_pos_embeddings(orig_pos, new_grid)
    
    expected_new_tokens = 24 * 24 + 1
    assert interpolated_pos.shape == (1, expected_new_tokens, 192), \
        f"Interpolated pos shape mismatch: {interpolated_pos.shape}"
    print(f"[+] PASS: Positional interpolation verified: (1, 197, 192) -> {interpolated_pos.shape}")
    
    print("[*] All Vision Transformer verification tests executed successfully!")


if __name__ == "__main__":
    run_vit_verification()
```

---

## Common mistakes and debugging

> [!pitfall]
> **Halving patch size $P$ silently multiplies attention cost by $16\times$, and interpolating positional embeddings without detaching `[CLS]` corrupts the 2D spatial grid.** Decreasing $P$ from $16$ to $8$ quadruples $N$ ($4\times$) and explodes $\mathcal{O}(N^2)$ attention FLOPs/memory by $16\times$; meanwhile, reshaping $N+1$ tokens (with `[CLS]`) into a 2D grid fails or scrambles spatial coordinates.

### 7.1 ImageNet-1K Training Collapse Without Augmentation
- **Antipattern:** Training a vanilla ViT-Base model from scratch on ImageNet-1K using standard CNN hyperparameters (SGD with momentum, no heavy data augmentation).
- **Root Cause:** Due to zero hard-coded translation equivariance and zero locality bias, ViT easily overfits to high-frequency training noise, stalling at $62\%$ top-1 accuracy (compared to ResNet-50's $76\%$).
- **Production Fix:** Training ViT from scratch on modest datasets requires the **DeiT recipe** (Touvron et al.): AdamW optimizer, cosine learning rate schedule, RandAugment, Mixup ($\alpha = 0.8$), CutMix ($\alpha = 1.0$), and Stochastic Depth (DropPath).

### 7.2 Positional Interpolation Shape Blindness
- **Antipattern:** Performing naive 1D linear interpolation across the flattened position embedding sequence:
  `F.interpolate(pos_embed, size=new_N, mode='linear')`
- **Root Cause:** Slicing a 2D image into 1D row-major scan lines destroys spatial neighbor relations: patch $(0, 13)$ is adjacent in 1D index to patch $(1, 0)$, but they reside on opposite horizontal edges of the image! 1D interpolation blends pixels across opposite sides of the frame.
- **Production Fix:** Always reshape to 2D grid $(H_{\text{grid}}, W_{\text{grid}})$ before performing 2D bicubic interpolation.

### 7.3 High-Resolution Quadratic Memory Bottleneck
- **Antipattern:** Deploying standard ViT on 4K medical imagery ($3840 \times 2160$) with $16 \times 16$ patches.
- **Root Cause:** Slicing yields $N = 240 \times 135 = 32,400$ patches. The raw attention matrix $(32,400 \times 32,400)$ requires $4.2\text{ GB}$ per layer in FP32, exhausting multi-GPU memory during batched inference.
- **Production Fix:** Use Hierarchical Vision Transformers (Swin Transformer with local shifted windows) or linear-complexity attention approximations (FlashAttention-2, cross-attention downsampling).

---

## Check your understanding

### Practical Exercises & Self-Assessment Drills

### Drill 1: Manual Calculation of ViT Token Dimensions
Consider an RGB image of resolution $H = 224, W = 224, C = 3$.
We apply a patch size of $P = 14$ and project into an embedding dimension $D = 384$.
1. Compute the number of patches $N$.
2. Compute the shape of the flattened patch tensor $\mathbf{x}_p$ prior to linear projection.
3. Compute the dimensions of the learnable projection matrix $\mathbf{E}$.
4. Compute the shape of the token sequence after adding the `[CLS]` token and position embeddings.

<details>
<summary>View Complete Worked Solution</summary>

**Step 1: Number of Patches $N$**
$$N = \frac{H \cdot W}{P^2} = \frac{224 \times 224}{14 \times 14} = 16 \times 16 = 256 \text{ patches}$$

**Step 2: Flattened Patch Tensor Shape**
Each patch has size $14 \times 14 \times 3 = 588$ pixel values.
$$\text{Shape of } \mathbf{x}_p = (N, P^2 \cdot C) = (256, 588)$$

**Step 3: Linear Projection Matrix $\mathbf{E}$**
$$\mathbf{E} \in \mathbb{R}^{(P^2 \cdot C) \times D} = \mathbb{R}^{588 \times 384}$$

**Step 4: Final Token Sequence Shape with `[CLS]`**
Total tokens = $N + 1 = 256 + 1 = 257$ tokens.
$$\mathbf{Z}_0 \in \mathbb{R}^{257 \times 384}$$
The position embedding tensor $\mathbf{E}_{\text{pos}}$ also has shape $(257, 384)$.
</details>

---

> [!cheatsheet] Vision Transformers (ViT) — Master Cheat Sheet
> ### 1. Patchification & Shapes
> - **Patch Count:** $N = \frac{H \cdot W}{P^2}$; flattened patch dim $= P^2 \cdot C$.
> - **Fused Projection:** `nn.Conv2d(C, D, kernel_size=P, stride=P)` $\to$ flatten $\to$ prepend `[CLS]` $\to$ add $\mathbf{E}_{\text{pos}} \in \mathbb{R}^{(N+1)\times D}$.
>
> ### 2. Encoder & Resolution Scaling
> - **Pre-LN Block:** $\mathbf{z}' = \mathbf{z} + \operatorname{MSA}(\operatorname{LN}(\mathbf{z}))$, $\mathbf{z}_{\text{out}} = \mathbf{z}' + \operatorname{MLP}(\operatorname{LN}(\mathbf{z}'))$ ($4\times$ GELU MLP).
> - **Patch Size Scaling:** Halving $P$ $\implies 4\times$ tokens $N \implies 16\times$ self-attention cost.
>
> ### 3. Production Checklist
> - [ ] Use bidirectional (unmasked) self-attention—all image patches are visible simultaneously
> - [ ] Detach `[CLS]` before reshaping $\mathbf{E}_{\text{pos}}$ to $(H_p, W_p)$ for bicubic resolution interpolation
> - [ ] Use strong augmentation (Mixup/CutMix/RandAugment) or pretrained weights on small datasets

### Try It Live (Browser Python)

Run this pure-Python ViT patch-count calculator and 3-token (`[CLS]` + 2 patches) scaled dot-product self-attention pass:

```python
import math

H, W, C, P, D = 224, 224, 3, 16, 4
num_patches = (H * W) // (P * P)
patch_dim = P * P * C
print(f"ViT-B/16: {num_patches} patches, patch_dim={patch_dim}, tokens_with_cls={num_patches + 1}")

tokens = [[1.0, 0.0, 0.5, 0.0], [0.0, 1.0, 0.0, 0.5], [1.0, 1.0, 0.0, 0.0]]
scale = 1.0 / math.sqrt(D)
scores = [sum(tokens[0][k] * tokens[j][k] for k in range(D)) * scale for j in range(3)]
m = max(scores)
exps = [math.exp(s - m) for s in scores]
attn = [e / sum(exps) for e in exps]
cls_out = [sum(attn[j] * tokens[j][k] for j in range(3)) for k in range(D)]
print(f"CLS attention weights: {[round(a, 4) for a in attn]}, CLS out: {[round(v, 4) for v in cls_out]}")
```

---

## Interview practice

### Scenario Drills

### Question 1: ViT vs. CNN Inductive Biases
**Interviewer:** *"If you have a dataset of only 5,000 labeled industrial defect images, would you select a ResNet-50 or a ViT-Base to train from scratch? What if you are allowed to use foundation model pretraining?"*

**Candidate Model Answer:**
"**1. Training From Scratch (5,000 Images):**
I would unequivocally select **ResNet-50**. 
- With only 5,000 samples, the hypothesis space must be strictly constrained. CNNs possess strong hard-coded inductive biases: **spatial locality** (pixels nearby are correlated) and **translation equivariance** (a defect is a defect regardless of coordinate offset). 
- ViT has virtually zero inductive bias: it must learn the concepts of edges, 2D proximity, and translation invariance purely from data. On 5,000 samples, ViT will severely overfit the position embeddings and patch token interactions, yielding poor test generalization.

**2. With Foundation Model Pretraining (e.g., ImageNet-21k, DINOv2, CLIP):**
I would select the **Vision Transformer (ViT-Base)**.
- Foundation ViTs pretrained on hundreds of millions of images have already learned rich, universal spatial representations and attention filters that surpass CNN receptive fields.
- Fine-tuning a pretrained ViT via parameter-efficient fine-tuning (LoRA or linear probing on the `[CLS]` token) leverages the superior representational capacity and global context of ViT, routinely outperforming fine-tuned CNNs on industrial defect detection."

---

### Question 2: Why [CLS] Token Instead of Global Average Pooling?
**Interviewer:** *"In ViT, why did the authors use a prepended learnable `[CLS]` token instead of simply taking the average over all output patch tokens (Global Average Pooling)? Can GAP be used in ViT?"*

**Candidate Model Answer:**
"**1. Historical & Architectural Motivation:**  
The authors intentionally adhered as strictly as possible to the standard BERT NLP Transformer architecture to prove that standard language models can process vision without domain-specific engineering. BERT used a prepended `[CLS]` token; hence ViT adopted it directly.

**2. Can Global Average Pooling (GAP) be used?**  
Yes. In fact, subsequent empirical studies (including the original ViT paper's appendix and DeiT) showed that **Global Average Pooling** over the final spatial patch tokens:
$$\mathbf{h}_{\text{GAP}} = \frac{1}{N} \sum_{i=1}^N \mathbf{z}_L^i$$
performs on par with, and sometimes slightly outperforms ($+0.2\%$ to $+0.4\%$), the `[CLS]` token when hyperparameters are properly tuned.

**3. Expressive Differences:**
- The `[CLS]` token acts as a dedicated, unconstrained global information aggregator that does not have to represent any physical spatial patch.
- However, if the learning rate or weight decay is suboptimally tuned, the `[CLS]` token can become an information bottleneck. Global Average Pooling forces every patch representation to remain semantically informative, which is why modern vision backbones (like Swin and DINOv2) often support both or favor GAP."

---

### Question 3: Computational Complexity of Patch Size
**Interviewer:** *"Derive the FLOPs and memory scaling of ViT self-attention as a function of image resolution $H, W$ and patch size $P$. What happens to compute and memory if you decrease patch size from $P = 16$ to $P = 8$?"*

**Candidate Model Answer:**
"**1. Number of Tokens $N$:**
$$N = \frac{H \cdot W}{P^2}$$

**2. Self-Attention Operations:**
For hidden dimension $D$:
- Q, K, V projections: $3 \times N \times D^2 = \mathcal{O}\left( \frac{HW}{P^2} D^2 \right)$
- Attention matrix computation ($\mathbf{Q} \mathbf{K}^T$): $N^2 \times D = \left( \frac{HW}{P^2} \right)^2 D = \mathcal{O}\left( \frac{H^2 W^2}{P^4} D \right)$
- Softmax and Value multiplication ($\mathbf{A} \mathbf{V}$): $\mathcal{O}\left( \frac{H^2 W^2}{P^4} D \right)$
- Output projection: $\mathcal{O}\left( \frac{HW}{P^2} D^2 \right)$

**3. Impact of Halving Patch Size ($P = 16 \to P = 8$):**
- Patch count $N$ increases by a factor of:
  $$\frac{N_{\text{new}}}{N_{\text{old}}} = \frac{P_{\text{old}}^2}{P_{\text{new}}^2} = \left(\frac{16}{8}\right)^2 = \mathbf{4\times}$$
- Linear projection FLOPs scale by $4\times$.
- Attention matrix size and quadratic attention FLOPs scale by:
  $$\left(\frac{P_{\text{old}}}{P_{\text{new}}}\right)^4 = 2^4 = \mathbf{16\times}!$$
Halving the patch size quadruples token count and increases attention memory and FLOPs by **16-fold**. This captures finer spatial detail (e.g., small defect detection), but demands massive GPU VRAM."

---

### Quick-Fire Interview Questions

> [!interview]
> **Why does a ViT typically lose to a ResNet when trained from scratch on a small dataset (e.g., 10k images), and how does it win at scale?**  
> ResNets hard-code 2D locality and translation equivariance in their $3 \times 3$ convolutions, giving strong sample efficiency on small datasets. ViTs lack these spatial inductive biases and must learn spatial structure from data, which underfits on small sets unless heavily regularized/augmented—but enables superior scaling on large pretraining corpora.

> [!interview]
> **How do you adapt a ViT pretrained at $224 \times 224$ to fine-tune at $384 \times 384$ without retraining from scratch?**  
> Split $\mathbf{E}_{\text{pos}}$ into the `[CLS]` embedding and the $N$ patch embeddings, reshape the patch embeddings into a 2D spatial grid $(H_p, W_p, D)$, apply 2D bicubic interpolation to the new grid size $(H'_p, W'_p, D)$, flatten, and re-concatenate `[CLS]`.

> [!interview]
> **Why is `nn.Conv2d(3, D, kernel_size=P, stride=P)` used for ViT patch embeddings instead of manual tensor slicing?**  
> Non-overlapping strided convolution with `kernel_size=P, stride=P` is mathematically identical to flattening each $P \times P \times C$ patch and multiplying by a linear projection matrix $\mathbf{E}$, while executing in a single fused cuDNN kernel.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Vision Transformers Quiz](/practice/quiz/nn05-05-vision-transformers-vit/).

<details>
<summary><strong>1. How many patch tokens does a $224 \times 224$ image produce with patch size $P = 16$?</strong></summary>

$(224/16)^2 = 14 \times 14 = 196$ patch tokens ($197$ total tokens including `[CLS]`).
</details>

<details>
<summary><strong>2. What happens to $\mathcal{O}(N^2)$ attention FLOPs if you halve patch size $P$ from $16$ to $8$?</strong></summary>

Patch count $N$ increases by $4\times$, so quadratic self-attention cost increases by $4^2 = 16\times$.
</details>

<details>
<summary><strong>3. Why does ViT use Pre-LayerNorm instead of Post-LayerNorm?</strong></summary>

Pre-LN keeps an uninterrupted identity residual path across blocks, stabilizing gradient flow without fragile warmup tuning.
</details>

<details>
<summary><strong>4. Why must `[CLS]` be excluded before 2D bicubic interpolation of positional embeddings?</strong></summary>

Because `[CLS]` is non-spatial; the remaining $N = H_p \times W_p$ embeddings form the 2D grid to be interpolated.
</details>

<details>
<summary><strong>5. Why does ViT use bidirectional rather than causal attention?</strong></summary>

All image patches are available simultaneously, so every patch should attend to full 2D context in all directions.
</details>

<details>
<summary><strong>6. True or False: Without positional embeddings, ViT self-attention cannot tell where in the image any patch came from.</strong></summary>

True: self-attention is permutation equivariant over unordered token sets.
</details>

## References

- [Kipf & Welling (2017), *Semi-Supervised Classification with Graph Convolutional Networks*](https://arxiv.org/abs/1609.02907)
- [Dosovitskiy et al. (2020), *An Image is Worth 16x16 Words: Vision Transformers*](https://arxiv.org/abs/2010.11929)
- [Radford et al. (2021), *Learning Transferable Visual Models From Natural Language Supervision (CLIP)*](https://arxiv.org/abs/2103.00020)

## Summary

- **Image-to-Token Pipeline:** `Conv2d(C, D, P, stride=P)` projects $P \times P$ patches into $N$ tokens, prepends `[CLS]`, and adds $\mathbf{E}_{\text{pos}}$.
- **Global Layer-1 Attention:** Bidirectional Pre-LN Transformer blocks give every patch a global receptive field from the first layer.
- **Inductive Bias Trade-off:** Fewer built-in spatial priors mean higher data/augmentation needs on small datasets, but stronger scaling on large corpora.
- **Resolution & Compute Scaling:** Fine-tuning at higher resolution uses 2D bicubic interpolation on patch positions, while smaller $P$ incurs $16\times$ attention cost per $2\times$ resolution step.

[$\leftarrow$ Previous Module: Over-Smoothing, Heterophily, and Link Prediction](../04-over-smoothing-heterophily-and-link-prediction/README.md) | [Track Overview](../README.md) | [Next Module: Multimodal Contrastive Learning: CLIP and SigLIP $\rightarrow$](../06-multimodal-contrastive-learning-clip-and-siglip/README.md)
