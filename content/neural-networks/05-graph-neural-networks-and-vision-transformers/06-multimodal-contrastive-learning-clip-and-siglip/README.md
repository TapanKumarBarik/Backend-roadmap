# Multimodal Contrastive Learning: CLIP and SigLIP

<!-- hero: hld -->
> **Estimated Time:** ~25 min reading · 30–45 min hands-on · **Compute:** CPU-compatible (GPU optional for larger runs)

> [!sixty]
> 1. **CLIP aligns vision and language on a unit hypersphere.** Dual encoders project images and captions to L2-normalized vectors so dot products equal cosine similarity in $[-1, 1]$.
> 2. **Temperature scaling $t = \exp(\tau)$ is essential—and dangerous if unclamped.** Cosine similarities in $[-1, 1]$ need $t$ (clamped $\le 100$) to sharpen softmax; unclamped $t$ explodes logits to `NaN`.
> 3. **InfoNCE requires a global $B \times B$ softmax synchronization.** At $B = 32{,}768$, every GPU must `all_gather` embeddings with autograd preservation to compute row/column denominators.
> 4. **SigLIP replaces global softmax with pairwise sigmoid loss.** Evaluating $\log(1 + \exp(-y_{ij}(t S_{ij} + b)))$ per pair eliminates the global partition function and scales cleanly across shards.
> 5. **Zero-shot classification turns prompts into classifier weights.** Encoding `"a photo of a {class}"` creates a linear head over unseen categories, serving retrieval in milliseconds via ANN search.
> **Prerequisites:** [Module 05: Vision Transformers (ViT)](../05-vision-transformers-vit-patch-embeddings/README.md), [Track 03: Attention Mechanisms and Transformers](../../03-recurrent-networks-and-sequence-models/README.md), [Track 01: Optimization & Loss Functions](../../01-optimization-regularization-and-pytorch/README.md).  
> **Estimated Time:** 30–35 min reading · 20 min hands-on | **Hardware:** CPU-only for small-batch InfoNCE/SigLIP verification; multi-GPU CUDA cluster for distributed `all_gather` benchmarks  
> **Target Audience:** Principal Multimodal AI Engineers, Foundation Model Infrastructure Architects, and Search & Retrieval Systems Specialists scaling dual-encoder pretraining.

This module is part of [Track 05: Graph Neural Networks & Vision Transformers](../README.md).

---

## Roadmap

Supervised vision models are trapped behind fixed label vocabularies. Contrastive multimodal models—CLIP and SigLIP—learn open-vocabulary visual-semantic alignment from raw web-scale `(image, text)` pairs without manual class annotation.

After this lecture you will be able to:
- Formulate dual-encoder L2-normalized cosine alignment and symmetric InfoNCE loss.
- Explain why learnable temperature clamping and differentiable `all_gather` are critical in distributed CLIP training.
- Derive SigLIP's decoupled pairwise sigmoid loss and negative bias initialization ($b \approx -10$).
- Build zero-shot prompt-ensemble classifiers and fast ANN image-text retrieval pipelines.

> [!key]
> CLIP aligns images and text via global batch-wise softmax (InfoNCE), whereas SigLIP decouples every pair into an independent binary sigmoid problem—removing global synchronization bottlenecks and unlocking small- and mega-batch scaling.

## Why this matters

> [!model]
> Think of **CLIP vs. SigLIP** like **grading on a relative curve vs. grading pass/fail**: CLIP forces every image to compete against all $B-1$ other captions in the global batch via softmax normalization, whereas SigLIP grades every `(image, caption)` pair independently on a binary scale with a strict negative-prior bias $b$.

Traditional computer vision architectures were constrained by **closed-set classification**: a model trained on ImageNet could only predict fixed categorical labels from a predefined vocabulary of 1,000 discrete integer IDs ($\{0, \dots, 999\}$). Classifying an unseen concept required collecting thousands of new annotated images, modifying the final classification layer, and fine-tuning the entire network.

In 2021, Radford et al. (OpenAI) revolutionized vision representation learning with **CLIP (Contrastive Language-Image Pretraining)**. By replacing closed-set discrete labels with raw, unconstrained natural language descriptions sourced from 400 million internet image-text pairs, CLIP formulated visual learning as a **joint multimodal embedding alignment** problem. An image and its caption are mapped into a shared latent space $\mathbb{R}^D$ where true pairs exhibit maximal cosine similarity and mismatched pairs are repelled.

**Step 1: Encode and normalize image-text pairs**

```mermaid
flowchart TD
    Images["Images I_1 .. I_B"] --> Vision["ViT-B/16 vision encoder"]
    Vision --> U["u_i = Enc(I_i) / ||Enc(I_i)||"]
    Texts["Texts T_1 .. T_B"] --> Text["Transformer text encoder"]
    Text --> V["v_j = Enc(T_j) / ||Enc(T_j)||"]
    U --> Similarity["Cosine matrix S_ij = u_i^T * v_j"]
    V --> Similarity
```

**Step 2: Choose a contrastive loss**

```mermaid
flowchart TD
    Similarity["Cosine similarity matrix S_ij"]
    Similarity --> InfoNCE["CLIP InfoNCE softmax: cross-GPU all-gather and global denominator"]
    Similarity --> SigLIP["SigLIP (Google 2023): pairwise binary sigmoid, no synchronization"]
```

However, CLIP's symmetric InfoNCE loss introduces a severe distributed systems bottleneck: computing the softmax denominator requires synchronizing activations across all distributed GPUs via expensive `all-gather` collective communications. 

In 2023, Zhai et al. (Google DeepMind) introduced **SigLIP (Sigmoid loss for Language-Image Pretraining)**. By replacing the multi-class softmax with independent pairwise binary sigmoid classifications, SigLIP completely eliminated the global normalization denominator. This enabled linear memory scaling, superior sample efficiency, and seamless batch-size scaling to over one million pairs.

## How it works

Trace one contrastive forward pass on a mini-batch of $B = 3$ `(image, text)` pairs projected into $D = 512$ dimensions:

```text
Images: (3, 3, 224, 224) ──[ ViT + L2 Norm ]──▶ U: (3, 512) ─┐
                                                             ├──[ t * (U @ V^T) ]──▶ S: (3, 3)
Texts:  (3, 77)          ──[ Text + L2 Norm ]─▶ V: (3, 512) ─┘
```

1. **Unit-norm cosine matrix:** If $\hat{\mathbf{u}}_0 \cdot \hat{\mathbf{v}}_0 = 0.8$ (matched pair) and $\hat{\mathbf{u}}_0 \cdot \hat{\mathbf{v}}_1 = 0.1$, $\hat{\mathbf{u}}_0 \cdot \hat{\mathbf{v}}_2 = -0.2$ (mismatches), raw cosines in $[-1, 1]$ are too flat for softmax.
2. **Temperature scaling ($t = \exp(\tau) = 10$):** Scaled logits become $[8.0, 1.0, -2.0]$.
3. **CLIP vs. SigLIP loss:**
   - **CLIP InfoNCE:** Softmax over row 0 gives $[0.9991, 0.0009, 0.00004]$, requiring all $B$ embeddings on every GPU.
   - **SigLIP:** Adds learned bias $b = -5.0$ to get logits $[3.0, -4.0, -7.0]$ and evaluates independent binary sigmoid $-\log\sigma(y_{ij} z_{ij})$ with $y_{ii}=+1, y_{i\ne j}=-1$—no global denominator needed!

**Predict before you slide:** In the lab below, predict how shrinking patch/token resolution or changing embedding scale affects contrastive compute vs. representation separability.

<!-- play: nn-gnn-vit-lab -->

---

## 1. CLIP: The Dual-Encoder Contrastive Framework

Let $\mathcal{D} = \{(I_1, T_1), (I_2, T_2), \dots, (I_B, T_B)\}$ be a mini-batch of $B$ paired images and natural language text descriptions.

The dual-encoder consists of two independent neural network backbones:
1. **Image Encoder $f_{\boldsymbol{\theta}}(I)$:** Typically a Vision Transformer (ViT) or ResNet mapping an image $I \in \mathbb{R}^{H \times W \times C}$ to a latent vector in $\mathbb{R}^{D_v}$.
2. **Text Encoder $g_{\boldsymbol{\phi}}(T)$:** A standard causal or bidirectional Transformer mapping a tokenized text sequence $T$ to a latent vector in $\mathbb{R}^{D_t}$.

### 1.1 Multimodal Projection & L2 Normalization

Both representations are projected into a shared multimodal latent space of dimension $D$ via linear projection layers $\mathbf{W}_I \in \mathbb{R}^{D_v \times D}$ and $\mathbf{W}_T \in \mathbb{R}^{D_t \times D}$:

$$\mathbf{u}_i = \mathbf{W}_I f_{\boldsymbol{\theta}}(I_i), \quad \mathbf{v}_j = \mathbf{W}_T g_{\boldsymbol{\phi}}(T_j)$$

Both embedding vectors are strictly **$L_2$-normalized** onto the unit hypersphere $\mathbb{S}^{D-1}$:

$$\hat{\mathbf{u}}_i = \frac{\mathbf{u}_i}{\|\mathbf{u}_i\|_2}, \quad \hat{\mathbf{v}}_j = \frac{\mathbf{v}_j}{\|\mathbf{v}_j\|_2}$$

Because both vectors have unit norm ($\|\hat{\mathbf{u}}_i\|_2 = \|\hat{\mathbf{v}}_j\|_2 = 1$), their Euclidean inner product is identical to their **cosine similarity**:

$$S_{ij} = \langle \hat{\mathbf{u}}_i, \hat{\mathbf{v}}_j \rangle = \cos(\mathbf{u}_i, \mathbf{v}_j) \in [-1, 1]$$

The batch similarity matrix $\mathbf{S} \in \mathbb{R}^{B \times B}$ has positive matching pairs along its main diagonal ($S_{ii}$) and $B^2 - B$ negative non-matching pairs on the off-diagonals ($S_{ij}, i \neq j$).

```
Similarity Matrix S (Batch B = 4):
          T1       T2       T3       T4
I1  [  +0.88,   -0.12,   +0.05,   -0.42  ]  <- Row Softmax (Image-to-Text)
I2  [  -0.15,   +0.92,   -0.08,   +0.11  ]
I3  [  +0.04,   -0.21,   +0.79,   -0.15  ]
I4  [  -0.31,   +0.08,   -0.14,   +0.85  ]
         ^
         |-- Column Softmax (Text-to-Image)
```

### 1.2 The Symmetric InfoNCE Contrastive Loss

CLIP scales the cosine similarity matrix by a learned logit scale parameter $e^{\tau}$, where $\tau \in \mathbb{R}$ is initialized to $\log(1 / 0.07) \approx 2.659$ and clamped to a maximum value of $\log(100) \approx 4.605$ to prevent numerical instability.

The model optimizes the **Symmetric InfoNCE Loss**, which is the average of two cross-entropy losses:

#### 1. Image-to-Text Loss (Row-wise Multi-Class Cross-Entropy):
$$\mathcal{L}_{\text{I2T}} = -\frac{1}{B} \sum_{i=1}^B \log \frac{\exp\left( S_{ii} \cdot e^{\tau} \right)}{\sum_{j=1}^B \exp\left( S_{ij} \cdot e^{\tau} \right)}$$

#### 2. Text-to-Image Loss (Column-wise Multi-Class Cross-Entropy):
$$\mathcal{L}_{\text{T2I}} = -\frac{1}{B} \sum_{j=1}^B \log \frac{\exp\left( S_{jj} \cdot e^{\tau} \right)}{\sum_{i=1}^B \exp\left( S_{ij} \cdot e^{\tau} \right)}$$

#### Total Symmetric CLIP Loss:
$$\mathcal{L}_{\text{CLIP}} = \frac{1}{2} \left( \mathcal{L}_{\text{I2T}} + \mathcal{L}_{\text{T2I}} \right)$$

### 1.3 Batch Size Dynamics & The Negative Sampling Imperative

Contrastive learning is fundamentally driven by the **hardness and diversity of negative samples**. In a batch of size $B = 32$, an image of a "golden retriever" is contrasted against only 31 random concepts (e.g., "airplane", "banana", "skyscraper"). Distinguishing a dog from a building is trivially easy and generates near-zero gradient signal.

To force the model to learn fine-grained visual features (e.g., distinguishing a "golden retriever" from a "labrador retriever"), the negative candidate pool must be vast. Radford et al. showed that CLIP's performance scales monotonically with batch size: they trained CLIP using an enormous batch size of:

$$B = 32,768 \text{ pairs}$$

At $B = 32,768$, each image is contrasted against $32,767$ competitive negative captions simultaneously.

---

## 2. The Distributed Softmax Synchronization Bottleneck

While an enormous batch size ($B = 32,768$) is mathematically ideal for InfoNCE, executing it on distributed GPU clusters introduces a severe communication and memory bottleneck:

**Step 1: Gather embeddings and expose the logits matrix**

```mermaid
sequenceDiagram
    participant GPU0 as GPU rank 0
    participant GPU1 as GPU rank 1
    participant NCCL as NCCL all-gather ring

    GPU0->>NCCL: Send local embeddings u_0 and v_0
    GPU1->>NCCL: Send local embeddings u_1 and v_1
    NCCL-->>GPU0: Global U and V have shape 32,768 x D
    Note over GPU0: Logits require B x B = 32,768 x 32,768 entries
    Note over GPU0: 32,768^2 x 4 bytes = 4.29 GB for logits alone
    Note over GPU0: Backward pass synchronizes the full B x B gradient
```

### 2.1 The Global Denominator Coupling

In InfoNCE, the loss for image $i$ on GPU 0 depends on the denominator:

$$\sum_{j=1}^B \exp(S_{ij} \cdot e^{\tau})$$

This denominator requires summing over **all $B$ text embeddings across all GPUs in the entire distributed cluster**. 

Under PyTorch Distributed Data Parallel (DDP), every GPU must execute an `all-gather` collective operation, pulling all $B$ image and text vectors into local memory. For $B = 65,536$, materializing the $B \times B$ logit matrix consumes $65,536^2 \times 4\text{ bytes} \approx 17.18\text{ GB}$ of VRAM per GPU *just for the forward activations*, triggering severe memory fragmentation and gradient communication overhead.

---

## 3. SigLIP: Decoupled Pairwise Sigmoid Loss

To break the distributed softmax bottleneck, Zhai et al. (Google DeepMind, 2023) introduced **SigLIP (Sigmoid loss for Language-Image Pretraining)**.

### 3.1 The SigLIP Mathematical Formulation

Instead of treating the $B$-way contrastive task as a single multi-class categorical softmax distribution, SigLIP decomposes the batch into $B \times B$ **independent binary classification problems**:
- For each positive pair $(i = j)$, the model predicts label $y_{ij} = +1$.
- For each negative pair $(i \neq j)$, the model predicts label $y_{ij} = -1$.

The probability of match is modeled via the standard logistic sigmoid function $\sigma(z) = \frac{1}{1 + e^{-z}}$:

$$P(y_{ij} = 1 \mid I_i, T_j) = \sigma\left( t \cdot \langle \hat{\mathbf{u}}_i, \hat{\mathbf{v}}_j \rangle + b \right)$$

where:
- $t = e^{\tau}$ is a learnable positive temperature scale.
- $b \in \mathbb{R}$ is a **learnable bias parameter** (critically required to absorb the extreme negative-to-positive class imbalance of $1 : (B-1)$).

The loss is the standard binary cross-entropy over all $B^2$ pairs:

$$\mathcal{L}_{\text{SigLIP}} = -\frac{1}{B} \sum_{i=1}^B \sum_{j=1}^B \log \sigma\left( z_{ij} \right)$$

where:

$$z_{ij} = \begin{cases} +(t \cdot \langle \hat{\mathbf{u}}_i, \hat{\mathbf{v}}_j \rangle + b) & \text{if } i = j \text{ (Positive Pair)} \\ -(t \cdot \langle \hat{\mathbf{u}}_i, \hat{\mathbf{v}}_j \rangle + b) & \text{if } i \neq j \text{ (Negative Pair)} \end{cases}$$

Compactly expressed using the sign indicator $y_{ij} = 2 \cdot \mathbb{I}(i = j) - 1 \in \{-1, +1\}$:

$$\mathcal{L}_{\text{SigLIP}} = -\frac{1}{B} \sum_{i=1}^B \sum_{j=1}^B \log \sigma\left( y_{ij} \left( t \cdot \hat{\mathbf{u}}_i^T \hat{\mathbf{v}}_j + b \right) \right)$$

```
Softmax (CLIP) vs Sigmoid (SigLIP):
  CLIP:   Loss_i = -log( exp(S_ii) / SUM_j exp(S_ij) )  <-- Global Denominator
  SigLIP: Loss_ij = -log( sigma( +/- (t * S_ij + b) ) )   <-- Completely Decoupled!
```

### 3.2 Architectural & Systems Advantages of SigLIP

1. **Zero Global Synchronization:**  
   Because there is no summation denominator across columns or rows, a GPU holding local shard $\mathbf{U}_{\text{local}}$ and $\mathbf{V}_{\text{local}}$ does not need to compute global softmax normalizations. Cross-GPU computation can be pipelined asynchronously using ring-based chunked streaming.
2. **Superior Performance at Smaller Batch Sizes:**  
   In InfoNCE, small batches ($B \le 4,096$) suffer because the softmax partition function $\sum_j \exp(S_{ij})$ is noisy and unstable. In SigLIP, the learned bias $b$ acts as an implicit regularizer for negative density; SigLIP achieves state-of-the-art zero-shot accuracy at $B = 4,096$ comparable to CLIP at $B = 32,768$.
3. **Linear Memory Scaling:**  
   The $B \times B$ loss can be computed in memory-efficient tiles/blocks:
   $$\text{Memory} = \mathcal{O}(B_{\text{chunk}} \times D)$$
   enabling training with batch sizes exceeding **$1,000,000$ pairs** across clusters.

---

## 4. Zero-Shot Classification Formulation

Once pretraining is complete, CLIP and SigLIP can perform **Zero-Shot Image Classification** across arbitrary unseen datasets without training a single classification weight.

**Step 1: Build zero-shot class weights from prompts**

```mermaid
flowchart TD
    Classes["Vocabulary: plane, car, dog, bird"] --> Prompts["Apply 'a photo of a {label}.' to each class"]
    Prompts --> Text["Pretrained text encoder g_phi(T)"]
    Text --> Weights["W_zero in R^(K x D)"]
```

**Step 2: Classify an image with cosine logits**

```mermaid
flowchart TD
    Image["Test image I_test"] --> Vision["u_test = L2Normalize(f_theta(I_test)) in R^(1 x D)"]
    Vision --> Logits["Logits = u_test @ W_zero^T"]
    Weights["W_zero in R^(K x D)"] --> Logits
    Logits --> Prediction["Softmax and argmax: dog, confidence 94.2%"]
```

### 4.1 Prompt Engineering & Ensembling
Given a classification task with $K$ discrete classes $\mathcal{C} = \{c_1, c_2, \dots, c_K\}$, we synthesize natural language prompts using domain-specific templates:

$$T_k = \text{"a photo of a } c_k\text{."}$$

To improve robustness, prompts are ensembled across $M$ linguistic templates (e.g., "a centered photo of a {}", "a close-up photograph of the {}", "a blurry picture of a {}"):

$$\mathbf{w}_k = \frac{1}{M} \sum_{m=1}^M \frac{g_{\boldsymbol{\phi}}(T_k^{(m)})}{\|g_{\boldsymbol{\phi}}(T_k^{(m)})\|_2}, \quad \hat{\mathbf{w}}_k = \frac{\mathbf{w}_k}{\|\mathbf{w}_k\|_2}$$

The matrix $\mathbf{W}_{\text{zero}} = [\hat{\mathbf{w}}_1, \hat{\mathbf{w}}_2, \dots, \hat{\mathbf{w}}_K]^T \in \mathbb{R}^{K \times D}$ acts as a **synthetic linear classification layer**.

### 4.2 Inference Scoring
For a test image $I_{\text{test}}$, we extract and normalize its visual embedding $\hat{\mathbf{u}} = \frac{f_{\boldsymbol{\theta}}(I_{\text{test}})}{\|f_{\boldsymbol{\theta}}(I_{\text{test}})\|_2} \in \mathbb{R}^{1 \times D}$. 

The prediction probabilities over all $K$ classes are computed directly via scaled dot-product:

$$P(y = k \mid I_{\text{test}}) = \frac{\exp\left( \hat{\mathbf{u}} \cdot \hat{\mathbf{w}}_k \cdot e^{\tau} \right)}{\sum_{j=1}^K \exp\left( \hat{\mathbf{u}} \cdot \hat{\mathbf{w}}_j \cdot e^{\tau} \right)}$$

$$\hat{y} = \arg\max_{k \in \{1, \dots, K\}} \left( \hat{\mathbf{u}} \cdot \hat{\mathbf{w}}_k \right)$$

---

## 5. Constructed Engineering Scenario

### The \$6.82M Visual Search Engine Outage

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

```
================================================================================
CONSTRUCTED ENGINEERING SCENARIO: #SEARCH-MULTI-9921
SEVERITY: P1 (Massive Cluster Hardware Lockup & Pipeline Outage)
SYSTEM: Distributed Multi-Modal Search Pretraining Cluster (VectorSearch-V3)
DATE: May 12, 2024
FINANCIAL LOSS: $6,820,000 in unrecoverable H100 GPU compute and SLA downtime
================================================================================
```

#### Incident Timeline
- **T-00:00 (May 10, 00:00 UTC):** ML Infrastructure initiates fine-tuning of a ViT-Giant CLIP model across 32 DGX-H100 nodes (256 $\times$ NVIDIA H100 80GB GPUs interconnected via 400Gbps InfiniBand).
- **T+06:00 (May 10, 06:00 UTC):** Researchers scale the global batch size from $32,768$ to $65,536$ to improve retrieval recall on rare product categories.
- **T+08:15 (May 10, 08:15 UTC):** NCCL ring communication times out on node rank 18. InfiniBand switches report line-rate packet congestion.
- **T+08:22 (May 10, 08:22 UTC):** PyTorch autograd engine throws catastrophic CUDA OOM exceptions across all 256 nodes simultaneously: `RuntimeError: CUDA out of memory. Tried to allocate 34.36 GiB`.
- **T+08:30 (May 10, 08:30 UTC):** Kubernetes liveness probes detect hung pods and restart worker containers. As pods restart, they immediately re-load the checkpoint, re-allocate the $65,536 \times 65,536$ tensor, and crash again, entering an endless cluster-wide crash loop.
- **T+48:00 (May 12, 00:00 UTC):** Operations team terminates the run. 48 hours of compute on 256 H100 GPUs is completely lost (\$6.82M in depreciated compute and cloud contractual commitments).

**Step 1: Gather the global batch and allocate logits**

```mermaid
sequenceDiagram
    participant Job as DDP trainer
    participant NCCL as NCCL all-gather
    participant Memory as GPU HBM3

    Job->>NCCL: Gather embeddings for global B = 65,536
    NCCL-->>Job: Embeddings shape 65,536 x 1,024
    Job->>Memory: Materialize S = U @ V^T with shape 65,536 x 65,536
    Note over Memory: Logits need 65,536^2 x 4 bytes = 17.18 GB
```

**Step 2: Trace backward buffers to process abort**

```mermaid
sequenceDiagram
    participant Job as DDP trainer
    participant Memory as GPU HBM3
    participant Autograd as PyTorch autograd

    Job->>Autograd: Compute InfoNCE and register backward graph
    Note over Autograd: Softmax backward materializes two 17.18 GB gradient buffers
    Autograd->>Memory: Request 34.36 GB contiguous
    Memory-->>Autograd: OOM with 68.2 GB allocated and 11.8 GB free
    Job->>Job: Abort with SIGKILL 137
```

#### Root Cause Analysis
1. **Quadratic Global Tensor Explosion in Distributed InfoNCE:**  
   The team implemented standard CLIP InfoNCE using PyTorch `torch.distributed.nn.all_gather`. At $B = 65,536$ with FP32 logits, the forward pass materialized a $65,536 \times 65,536$ similarity matrix ($17.18\text{ GB}$).
2. **Autograd Memory Duplication in Softmax Backward:**  
   During backpropagation, PyTorch's cross-entropy autograd engine must save the normalized softmax probability matrix and allocate an equal-sized gradient buffer. Total memory reserved solely for the loss function exceeded **$51.54\text{ GB}$**, leaving less than 28 GB of VRAM for the 1-billion-parameter ViT-Giant model weights and activations.
3. **Absence of Memory Tiling:**  
   The loss was computed monolithically rather than streamed in chunks across micro-batches.

#### Architecture Remediation
- **Migration to SigLIP Formulation:** Replaced InfoNCE with SigLIP. Because SigLIP decouples the $B \times B$ matrix into independent binary evaluations, materializing the full $65,536 \times 65,536$ matrix is completely unnecessary.
- **Chunked Ring Streaming:** Implemented chunked matrix multiplication: computed binary cross-entropy in streaming tiles of $2,048 \times 2,048$ ($16\text{ MB}$ per chunk), reducing memory overhead by **$99.9\%$**.
- Peak GPU memory consumption during loss computation dropped from **$51.5\text{ GB}$ to $32\text{ MB}$**, eliminating OOM crashes and accelerating training throughput by $1.8\times$.

---

## Build it step by step

Below is a complete, production-grade PyTorch implementation containing:
1. **Dual-Encoder Architecture** with an image Transformer encoder and a text Transformer encoder.
2. **InfoNCE Symmetric Loss** with learnable clamped logit scale $\tau$.
3. **SigLIP Loss Engine** with learnable temperature $t$ and bias $b$, featuring a memory-efficient chunked computation mode.
4. **Zero-Shot Classification Inference Harness** demonstrating open-vocabulary prediction.

```python
"""
Production-Grade CLIP and SigLIP Implementation from Scratch in PyTorch.
Features Dual-Encoder Model, InfoNCE Loss, SigLIP Loss, and Zero-Shot Classification.
"""

import math
from typing import Tuple, List, Dict
import torch
import torch.nn as nn
import torch.nn.functional as F


# ============================================================================
# 1. Dual-Encoder Vision-Language Model
# ============================================================================

class SimpleVisionEncoder(nn.Module):
    """Patch-based Vision Transformer backbone."""
    def __init__(self, img_size: int = 64, patch_size: int = 8, in_channels: int = 3, embed_dim: int = 128) -> None:
        super().__init__()
        self.num_patches = (img_size // patch_size) ** 2
        self.patch_proj = nn.Conv2d(in_channels, embed_dim, kernel_size=patch_size, stride=patch_size)
        self.cls_token = nn.Parameter(torch.randn(1, 1, embed_dim) * 0.02)
        self.pos_embed = nn.Parameter(torch.randn(1, self.num_patches + 1, embed_dim) * 0.02)
        
        encoder_layer = nn.TransformerEncoderLayer(
            d_model=embed_dim, nhead=4, dim_feedforward=embed_dim * 4,
            dropout=0.0, activation="gelu", batch_first=True, norm_first=True
        )
        self.transformer = nn.TransformerEncoder(encoder_layer, num_layers=3)
        self.norm = nn.LayerNorm(embed_dim)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        B = x.shape[0]
        # Patch projection: (B, C, H, W) -> (B, embed_dim, N) -> (B, N, embed_dim)
        feat = self.patch_proj(x).flatten(2).transpose(1, 2)
        cls_tokens = self.cls_token.expand(B, -1, -1)
        tokens = torch.cat([cls_tokens, feat], dim=1) + self.pos_embed
        out = self.transformer(tokens)
        return self.norm(out[:, 0]) # Return [CLS] token representation


class SimpleTextEncoder(nn.Module):
    """Transformer text encoder with causal masking."""
    def __init__(self, vocab_size: int = 1000, max_seq_len: int = 32, embed_dim: int = 128) -> None:
        super().__init__()
        self.token_embed = nn.Embedding(vocab_size, embed_dim)
        self.pos_embed = nn.Parameter(torch.randn(1, max_seq_len, embed_dim) * 0.02)
        
        encoder_layer = nn.TransformerEncoderLayer(
            d_model=embed_dim, nhead=4, dim_feedforward=embed_dim * 4,
            dropout=0.0, activation="gelu", batch_first=True, norm_first=True
        )
        self.transformer = nn.TransformerEncoder(encoder_layer, num_layers=3)
        self.norm = nn.LayerNorm(embed_dim)

    def forward(self, token_ids: torch.Tensor) -> torch.Tensor:
        B, seq_len = token_ids.shape
        x = self.token_embed(token_ids) + self.pos_embed[:, :seq_len, :]
        out = self.transformer(x)
        # Pool: take representation at end-of-sequence token (or max pool)
        return self.norm(out.mean(dim=1))


class DualEncoderModel(nn.Module):
    """Full CLIP / SigLIP Dual-Encoder Model with shared projection space."""
    def __init__(self, visual_dim: int = 128, text_dim: int = 128, proj_dim: int = 64) -> None:
        super().__init__()
        self.visual_encoder = SimpleVisionEncoder(embed_dim=visual_dim)
        self.text_encoder = SimpleTextEncoder(embed_dim=text_dim)
        
        # Multimodal projection heads
        self.visual_proj = nn.Linear(visual_dim, proj_dim, bias=False)
        self.text_proj = nn.Linear(text_dim, proj_dim, bias=False)

    def encode_image(self, images: torch.Tensor) -> torch.Tensor:
        """Returns L2-normalized image embeddings (B, proj_dim)."""
        feat = self.visual_encoder(images)
        proj = self.visual_proj(feat)
        return F.normalize(proj, p=2, dim=-1)

    def encode_text(self, text_tokens: torch.Tensor) -> torch.Tensor:
        """Returns L2-normalized text embeddings (B, proj_dim)."""
        feat = self.text_encoder(text_tokens)
        proj = self.text_proj(feat)
        return F.normalize(proj, p=2, dim=-1)

    def forward(self, images: torch.Tensor, text_tokens: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        u = self.encode_image(images)
        v = self.encode_text(text_tokens)
        return u, v


# ============================================================================
# 2. InfoNCE Loss (Classic CLIP)
# ============================================================================

class InfoNCELoss(nn.Module):
    """
    Symmetric InfoNCE Loss with learned clamped logit scale:
    L = 0.5 * (CrossEntropy(S, targets) + CrossEntropy(S^T, targets))
    """
    def __init__(self, init_tau: float = 2.659, max_tau: float = 4.605) -> None:
        super().__init__()
        self.tau = nn.Parameter(torch.tensor(init_tau))
        self.max_tau = max_tau

    def forward(self, u: torch.Tensor, v: torch.Tensor) -> torch.Tensor:
        """
        Args:
            u: L2-normalized image embeddings (B, D).
            v: L2-normalized text embeddings (B, D).
        Returns:
            Scalar symmetric cross-entropy loss.
        """
        B = u.shape[0]
        # Clamp logit scale to prevent numerical instability
        logit_scale = torch.exp(torch.clamp(self.tau, max=self.max_tau))
        
        # Cosine similarity matrix: (B, B)
        logits = (u @ v.T) * logit_scale
        labels = torch.arange(B, device=u.device)
        
        loss_i2t = F.cross_entropy(logits, labels)
        loss_t2i = F.cross_entropy(logits.T, labels)
        return 0.5 * (loss_i2t + loss_t2i)


# ============================================================================
# 3. SigLIP Loss (Decoupled Sigmoid Contrastive)
# ============================================================================

class SigLIPLoss(nn.Module):
    """
    SigLIP: Sigmoid Loss for Language-Image Pretraining (Zhai et al., 2023).
    L = -(1/B) * \sum_{i,j} log( sigmoid( y_ij * (t * u_i^T v_j + b) ) )
    where y_ij = +1 if i == j else -1.
    """
    def __init__(self, init_t: float = 10.0, init_b: float = -10.0) -> None:
        super().__init__()
        # Learnable log temperature scale t and bias b
        self.log_t = nn.Parameter(torch.tensor(math.log(init_t)))
        self.b = nn.Parameter(torch.tensor(init_b))

    def forward(self, u: torch.Tensor, v: torch.Tensor, chunk_size: Optional[int] = None) -> torch.Tensor:
        """
        Args:
            u: L2-normalized image embeddings (B, D).
            v: L2-normalized text embeddings (B, D).
            chunk_size: Optional tiling size for linear memory scaling.
        Returns:
            Scalar SigLIP loss.
        """
        B = u.shape[0]
        t = torch.exp(self.log_t)
        
        if chunk_size is None or chunk_size >= B:
            # Monolithic calculation
            # Cosine similarity matrix: (B, B)
            sim = u @ v.T
            logits = t * sim + self.b
            
            # Construct target sign matrix: +1 on diagonal, -1 on off-diagonals
            labels = 2.0 * torch.eye(B, device=u.device) - 1.0
            
            # -log(sigmoid(y * logits)) = log(1 + exp(-y * logits)) = softplus(-y * logits)
            loss = F.softplus(-labels * logits).sum() / B
            return loss
        else:
            # Memory-Efficient Chunked / Streaming calculation: O(chunk_size * D) VRAM!
            total_loss = 0.0
            for i_start in range(0, B, chunk_size):
                i_end = min(i_start + chunk_size, B)
                u_chunk = u[i_start:i_end] # (chunk_u, D)
                chunk_u_size = i_end - i_start
                
                for j_start in range(0, B, chunk_size):
                    j_end = min(j_start + chunk_size, B)
                    v_chunk = v[j_start:j_end] # (chunk_v, D)
                    
                    # Compute sub-tile logits
                    logits_chunk = t * (u_chunk @ v_chunk.T) + self.b
                    
                    # Compute sub-tile labels
                    row_idx = torch.arange(i_start, i_end, device=u.device).unsqueeze(1)
                    col_idx = torch.arange(j_start, j_end, device=u.device).unsqueeze(0)
                    labels_chunk = torch.where(row_idx == col_idx, 1.0, -1.0)
                    
                    total_loss += F.softplus(-labels_chunk * logits_chunk).sum()
                    
            return total_loss / B


# ============================================================================
# 4. Zero-Shot Classification Engine
# ============================================================================

def zero_shot_predict(
    model: DualEncoderModel,
    images: torch.Tensor,
    class_token_ids: Dict[str, torch.Tensor]
) -> List[Tuple[str, float]]:
    """
    Performs open-vocabulary zero-shot classification over candidate classes.
    """
    model.eval()
    with torch.no_grad():
        # 1. Encode target test images
        u_test = model.encode_image(images) # (B, D)
        
        # 2. Encode text prompts for all candidate classes
        class_names = list(class_token_ids.keys())
        text_list = [class_token_ids[name] for name in class_names]
        text_tensor = torch.cat(text_list, dim=0) # (K, seq_len)
        w_classes = model.encode_text(text_tensor) # (K, D)
        
        # 3. Compute cosine affinities: (B, K)
        affinities = u_test @ w_classes.T
        probabilities = F.softmax(affinities * 10.0, dim=-1)
        
        top_probs, top_indices = torch.max(probabilities, dim=-1)
        results = [(class_names[idx.item()], top_probs[i].item()) for i, idx in enumerate(top_indices)]
        return results


# ============================================================================
# Verification Suite
# ============================================================================

def run_clip_siglip_verification() -> None:
    print("[*] Commencing Multimodal Contrastive (CLIP & SigLIP) Suite...")
    torch.manual_seed(42)
    
    B = 16
    proj_dim = 32
    
    # 1. Test InfoNCE Loss Forward Pass
    u = F.normalize(torch.randn(B, proj_dim), p=2, dim=-1)
    v = F.normalize(torch.randn(B, proj_dim), p=2, dim=-1)
    
    infonce = InfoNCELoss()
    loss_clip = infonce(u, v)
    assert not torch.isnan(loss_clip), "NaN detected in InfoNCE loss!"
    print(f"[+] PASS: InfoNCE Loss computed successfully: {loss_clip.item():.4f}")
    
    # 2. Test SigLIP Loss Monolithic vs. Chunked Equivalence
    siglip = SigLIPLoss(init_t=10.0, init_b=-5.0)
    loss_siglip_mono = siglip(u, v, chunk_size=None)
    loss_siglip_chunked = siglip(u, v, chunk_size=4) # Tile in chunks of 4
    
    diff = torch.abs(loss_siglip_mono - loss_siglip_chunked).item()
    assert diff < 1e-4, f"SigLIP chunked computation diverges from monolithic! Diff: {diff}"
    print(f"[+] PASS: SigLIP chunked streaming is mathematically identical to monolithic (Diff: {diff:.2e}).")
    print(f"    SigLIP Loss: {loss_siglip_mono.item():.4f}")

    # 3. Test Full Dual-Encoder Forward Pass & Zero-Shot Classification
    model = DualEncoderModel(visual_dim=64, text_dim=64, proj_dim=proj_dim)
    model.eval()
    
    test_imgs = torch.randn(2, 3, 64, 64)
    # Mock tokenized prompts for 3 classes: "dog", "car", "airplane"
    candidate_tokens = {
        "dog": torch.randint(1, 500, (1, 16)),
        "car": torch.randint(1, 500, (1, 16)),
        "airplane": torch.randint(1, 500, (1, 16))
    }
    
    predictions = zero_shot_predict(model, test_imgs, candidate_tokens)
    print("\n--- Zero-Shot Predictions ---")
    for i, (pred_class, conf) in enumerate(predictions):
        print(f"Image {i}: Predicted '{pred_class}' with confidence {conf:.4f}")
        
    print("[*] All CLIP & SigLIP verification tests completed successfully!")


if __name__ == "__main__":
    run_clip_siglip_verification()
```

---

## Common mistakes and debugging

> [!pitfall]
> **Using standard `dist.all_gather` without restoring local gradients or leaving temperature $t$ unclamped breaks distributed contrastive training.** Standard `all_gather` detaches gradients across devices, collapsing contrastive learning; meanwhile, unclamped $\exp(\tau) > 100$ drives softmax into numerical overflow and `NaN` loss.

### 7.1 False Negatives in Massive Web-Scraped Batches
- **Antipattern:** Training CLIP on massive internet scrapes without deduplicating captions.
- **Root Cause:** At $B = 32,768$, multiple images in the exact same batch often possess near-identical captions (e.g., two different images captioned "sunset on the beach"). InfoNCE treats the second image as an **extreme negative**, actively penalizing the vision encoder for projecting the second sunset near the "sunset" text embedding.
- **Production Fix:** Apply **Caption Semantic Deduplication** or use **Soft-Target / Margin-Based InfoNCE** where off-diagonal ground-truth similarities $\tau_{ij} > 0.85$ are not penalized.

### 7.2 Missing Bias Term in SigLIP ($b = 0$)
- **Antipattern:** Implementing SigLIP using only the temperature scale $t$ without the learnable bias parameter $b$:
  $$\mathcal{L} = -\sum \log \sigma(y_{ij} \cdot t \cdot S_{ij})$$
- **Root Cause:** In a batch of size $B = 4,096$, the ratio of negative pairs to positive pairs is $4,095 : 1$. Without a negative bias $b \approx \log(1 / (B - 1)) \approx -8.3$, the network predicts high negative probability by driving temperature $t \to 0$, causing gradient collapse.
- **Production Fix:** Always include the learnable scalar bias parameter initialized to $b \approx -10.0$.

### 7.3 Modality Gap Phenomenon
- **Antipattern:** Assuming that because images and text are aligned by cosine similarity, image embeddings and text embeddings occupy the identical geometric distribution in $\mathbb{R}^D$.
- **Root Cause:** Liang et al. (*Mind the Gap: Understanding the Modality Gap in Multi-modal Contrastive Representation*, NeurIPS 2022) proved that image and text representations reside in **two completely disjoint topological cones** separated by a constant displacement vector $\boldsymbol{\delta} \in \mathbb{R}^D$ due to asymmetric initialization and cone-effect geometry.
- **Production Fix:** When performing cross-modal generation or clustering, subtract the empirical modality gap offset vector $\bar{\mathbf{u}} - \bar{\mathbf{v}}$ before downstream Euclidean operations.

---

## Check your understanding

### Practical Exercises & Self-Assessment Drills

### Drill 1: Manual Calculation of InfoNCE vs. SigLIP Loss
Consider a mini-batch of size $B = 2$ with pre-computed cosine similarities:
$$S = \begin{bmatrix} S_{11} & S_{12} \\ S_{21} & S_{22} \end{bmatrix} = \begin{bmatrix} 0.8 & 0.2 \\ 0.1 & 0.9 \end{bmatrix}$$

Assume temperature scale $t = 2.0$ and bias $b = -1.0$.
1. Compute the InfoNCE Image-to-Text loss for image 1: $\mathcal{L}_{\text{I2T}}^{(1)}$ (using scale factor $t = 2.0$).
2. Compute the SigLIP loss for pair $(1, 1)$ (positive) and pair $(1, 2)$ (negative).

<details>
<summary>View Complete Worked Solution</summary>

**Step 1: InfoNCE Image-to-Text Loss for Image 1**
Logits for row 1:
- $z_{11} = t \cdot S_{11} = 2.0 \times 0.8 = 1.6$
- $z_{12} = t \cdot S_{12} = 2.0 \times 0.2 = 0.4$

Softmax denominator:
$$\sum_{j=1}^2 \exp(z_{1j}) = \exp(1.6) + \exp(0.4) = 4.9530 + 1.4918 = 6.4448$$

Loss:
$$\mathcal{L}_{\text{I2T}}^{(1)} = -\log\left( \frac{\exp(1.6)}{6.4448} \right) = -\log(0.7685) \approx \mathbf{0.2633}$$

**Step 2: SigLIP Loss for Pairs $(1, 1)$ and $(1, 2)$**
Recall: $\mathcal{L}_{ij} = \log\left( 1 + \exp(-y_{ij}(t \cdot S_{ij} + b)) \right)$

- **Positive Pair $(1, 1)$ ($y_{11} = +1$):**
  $$\text{Logit} = t \cdot S_{11} + b = 2.0 \times 0.8 + (-1.0) = 1.6 - 1.0 = 0.6$$
  $$\mathcal{L}_{11} = \log(1 + \exp(-0.6)) = \log(1 + 0.5488) = \log(1.5488) \approx \mathbf{0.4375}$$

- **Negative Pair $(1, 2)$ ($y_{12} = -1$):**
  $$\text{Logit} = t \cdot S_{12} + b = 2.0 \times 0.2 + (-1.0) = 0.4 - 1.0 = -0.6$$
  $$\mathcal{L}_{12} = \log(1 + \exp(-(-1) \cdot (-0.6))) = \log(1 + \exp(-0.6)) = \log(1.5488) \approx \mathbf{0.4375}$$

**Result:** InfoNCE loss isolates row context; SigLIP evaluates each pair independently.
</details>

---

> [!cheatsheet] Multimodal Contrastive Learning (CLIP & SigLIP) — Master Cheat Sheet
> ### 1. Loss Formulations
> - **CLIP InfoNCE:** $\mathcal{L}_{\text{CLIP}} = \frac{1}{2}(\mathcal{L}_{\text{I2T}} + \mathcal{L}_{\text{T2I}})$ over logits $t \cdot (\hat{\mathbf{I}}\hat{\mathbf{T}}^T)$, with $t = \min(\exp(\tau), 100)$.
> - **SigLIP Pairwise:** $\mathcal{L}_{\text{SigLIP}} = \frac{1}{B^2}\sum_{i,j} \log\!\left(1 + \exp(-y_{ij}(t S_{ij} + b))\right)$, $y_{ij} \in \{+1, -1\}$, $b_{\text{init}} \approx -10$.
>
> ### 2. Zero-Shot & Retrieval
> - **Zero-Shot Classifier:** Encode prompt templates per class, L2-normalize, and take $\arg\max_c \mathbf{i}_e^T \mathbf{t}_c$.
> - **Serving:** Precompute image embeddings offline into FAISS/HNSW; run only the text encoder per query.
>
> ### 3. Production Checklist
> - [ ] L2-normalize both image and text embeddings before computing $S = \hat{\mathbf{I}}\hat{\mathbf{T}}^T$
> - [ ] Clamp learnable temperature $\exp(\tau) \le 100.0$
> - [ ] Preserve autograd on the local rank's slice when gathering negatives across DDP GPUs

### Try It Live (Browser Python)

Run this pure-Python simulation computing L2-normalized cosine similarity, CLIP InfoNCE I2T loss, and SigLIP pairwise loss on a $3 \times 3$ batch:

```python
import math

def l2_norm(v):
    n = math.sqrt(sum(x * x for x in v))
    return [x / n for x in v]

imgs = [l2_norm([1.0, 0.2]), l2_norm([0.1, 1.0]), l2_norm([-0.8, 0.6])]
txts = [l2_norm([0.9, 0.3]), l2_norm([0.2, 0.9]), l2_norm([-0.7, 0.7])]
t = 2.0
S = [[sum(imgs[i][k] * txts[j][k] for k in range(2)) for j in range(3)] for i in range(3)]

infonce = 0.0
for i in range(3):
    logits = [t * S[i][j] for j in range(3)]
    m = max(logits)
    log_denom = m + math.log(sum(math.exp(l - m) for l in logits))
    infonce += -(logits[i] - log_denom) / 3.0

b = -1.0
siglip = 0.0
for i in range(3):
    for j in range(3):
        y = 1.0 if i == j else -1.0
        z = y * (t * S[i][j] + b)
        siglip += math.log(1.0 + math.exp(-z)) / 9.0

print(f"CLIP InfoNCE I2T loss: {infonce:.4f} | SigLIP pairwise loss: {siglip:.4f}")
```

---

## Interview practice

### Scenario Drills

### Question 1: InfoNCE vs. SigLIP Mathematical Gradients
**Interviewer:** *"Derive the gradient of the InfoNCE loss vs. the SigLIP loss with respect to the similarity logit $S_{ij}$. How does the gradient of negative pairs behave when $B \to \infty$?"*

**Candidate Model Answer:**
"**1. InfoNCE Gradient:**
Let $z_{ij} = S_{ij} / \tau$. The InfoNCE row-loss is:
$$\mathcal{L}_i = -\log \frac{\exp(z_{ii})}{\sum_{k=1}^B \exp(z_{ik})} = -z_{ii} + \log \sum_{k=1}^B \exp(z_{ik})$$
Differentiating with respect to logit $z_{ij}$:
$$\frac{\partial \mathcal{L}_i}{\partial z_{ij}} = p_{ij} - \mathbb{I}(i = j)$$
where $p_{ij} = \frac{\exp(z_{ij})}{\sum_k \exp(z_{ik})}$ is the softmax probability.
- For the positive pair ($i = j$): $\frac{\partial \mathcal{L}}{\partial z_{ii}} = p_{ii} - 1 \le 0$ (pushes score higher).
- For a negative pair ($i \neq j$): $\frac{\partial \mathcal{L}}{\partial z_{ij}} = p_{ij} \ge 0$ (pushes score lower).
Notice that the negative gradient magnitude is $p_{ij}$. In a massive batch where $B = 100,000$, $p_{ij}$ is normalized across 100,000 candidates: for an average negative pair, $p_{ij} \approx \frac{1}{B} \to 0$. Individual negative gradients become vanishingly tiny, forcing optimizer step sizes to rely on aggregated batch statistics.

**2. SigLIP Gradient:**
Let $z_{ij} = y_{ij}(t \cdot S_{ij} + b)$, where $y_{ij} \in \{-1, +1\}$.
$$\mathcal{L}_{ij} = -\log \sigma(z_{ij})$$
Using the property $\sigma'(-x) = \sigma(x) \sigma(-x)$:
$$\frac{\partial \mathcal{L}_{ij}}{\partial S_{ij}} = -t \cdot y_{ij} \left( 1 - \sigma(z_{ij}) \right) = -t \cdot y_{ij} \cdot \sigma(-z_{ij})$$
- For a positive pair ($y_{ii} = +1$): Gradient is $-t \cdot \sigma(-(t S_{ii} + b))$.
- For a negative pair ($y_{ij} = -1$): Gradient is $+t \cdot \sigma(+(t S_{ij} + b))$.
**Crucial Distinction:** The negative pair gradient in SigLIP depends **only on its own pair logit** $t S_{ij} + b$, and is completely independent of batch size $B$. If a negative pair has high false affinity ($S_{ij} \gg 0$), it receives a powerful, non-vanishing repulsive gradient regardless of whether $B = 32$ or $B = 1,000,000$."

---

### Question 2: Zero-Shot Prompt Engineering Mechanics
**Interviewer:** *"Why does classifying an image with the prompt 'a photo of a dog' achieve 5% higher accuracy in CLIP than simply prompting with the raw class string 'dog'?"*

**Candidate Model Answer:**
"**1. Training Distribution Alignment:**  
CLIP was pretrained on 400 million internet image-text pairs consisting of full natural language sentences (e.g., alt-text, image captions, Wikipedia descriptions). Internet captions are overwhelmingly full phrases: *'A photo of my dog playing in the park'*, rarely isolated single-word nouns like *'dog'*. 
Prompting with a full sentence structure matches the linguistic distribution and positional syntax seen by the text Transformer during pretraining.

**2. Polysemy and Context Disambiguation:**  
An isolated token like *'crane'* or *'boxer'* is fundamentally ambiguous:
- *'crane'* can denote a bird or heavy construction machinery.
- *'boxer'* can denote a dog breed or a professional athlete.
By providing syntactic framing—*'a photo of a crane, a type of bird'* vs *'a photo of a crane at a construction site'*—the text Transformer's self-attention heads route token embeddings away from polysemous confusion and toward the visual semantics of the target image."

---

### Question 3: Temperature Scaling Stability
**Interviewer:** *"In CLIP, why is the learned logit scale parameter $\tau$ clamped to a maximum value ($\log(100)$), while standard Transformer attention uses a fixed scaling factor $1 / \sqrt{d_k}$?"*

**Candidate Model Answer:**
"**1. The Role of $\tau$ in Contrastive Softmax:**  
In InfoNCE, cosine similarity $S_{ij} \in [-1, 1]$ is strictly bounded. If $\tau$ is small (or scale $1/\tau$ is unscaled), the dynamic range of logits is only $[-1, 1]$. 
Passing values in $[-1, 1]$ into a softmax function over 32,768 classes produces an almost uniform probability distribution ($\exp(1) \approx 2.718$ vs $\exp(-1) \approx 0.367$). To make the softmax sharp enough to isolate the correct class, the scale factor $e^{\tau}$ must be large (e.g., $e^{\tau} \approx 100$).

**2. Why it Must be Clamped at $\log(100)$:**  
If $\tau$ is allowed to grow without bound, the optimizer can artificially minimize training loss simply by driving $e^{\tau} \to \infty$. 
When $e^{\tau} \gg 100$, small numerical differences in cosine similarity (e.g., $S_{ii} = 0.82$ vs $S_{ij} = 0.81$) are amplified into huge logit differences ($820$ vs $810$), causing the softmax distribution to collapse into a hard one-hot $\text{argmax}$.
This produces three catastrophic failure modes:
1. **Numerical Overflow:** $\exp(820)$ overflows FP32 ($> 10^{38}$), causing `NaN` gradients.
2. **Vanishing Gradients on Hard Negatives:** When the softmax saturates into a hard delta function, gradients on all non-winning negative pairs vanish to zero ($p_{ij} \to 0$). Clamping $\tau \le \log(100)$ guarantees a stable entropy floor throughout training."

---

### Quick-Fire Interview Questions

> [!interview]
> **Why does SigLIP scale better across distributed GPUs than CLIP's InfoNCE loss?**  
> InfoNCE requires a global softmax denominator across all $B$ samples in the batch, forcing all-gather synchronization and $\mathcal{O}(B^2)$ global memory. SigLIP replaces softmax with independent pairwise binary sigmoid losses, eliminating the global partition function and allowing chunked or ring-style computation.

> [!interview]
> **Why is the learnable bias $b$ initialized to a large negative value (e.g., $-10$) in SigLIP?**  
> In a $B \times B$ batch, there are $B$ positive pairs and $B^2 - B$ negative pairs. Initializing $b \approx -10$ aligns initial sigmoid predictions with the low positive prior, preventing early gradients from being overwhelmed by negatives.

> [!interview]
> **Why must CLIP clamp its learnable temperature $t = \exp(\tau)$ and L2-normalize embeddings?**  
> L2 normalization prevents the model from inflating vector norms to cheat softmax confidence; clamping $t \le 100$ prevents $\exp(\tau)$ from growing unboundedly and causing logit/gradient explosion.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Multimodal CLIP & SigLIP Quiz](/practice/quiz/nn05-06-multimodal-clip-siglip/).

<details>
<summary><strong>1. Why are CLIP embeddings L2-normalized before computing the similarity matrix?</strong></summary>

To restrict dot products to cosine similarity in $[-1, 1]$ so the network cannot minimize loss simply by growing embedding norms.
</details>

<details>
<summary><strong>2. In a batch of $B = 4$ pairs, how many positive and negative pairs exist in the $B \times B$ similarity matrix?</strong></summary>

$4$ positive diagonal pairs and $4^2 - 4 = 12$ off-diagonal negative pairs.
</details>

<details>
<summary><strong>3. What does SigLIP's pairwise loss replace InfoNCE's global softmax with?</strong></summary>

Independent binary sigmoid cross-entropy $\log(1 + \exp(-y_{ij}(t S_{ij} + b)))$ over each pair $(i, j)$.
</details>

<details>
<summary><strong>4. Why does prompt ensembling (e.g., `"a photo of a {class}"`) improve CLIP zero-shot accuracy?</strong></summary>

Pretraining captions are full descriptive sentences; wrapping bare labels in templates aligns the text encoder's input distribution with pretraining.
</details>

<details>
<summary><strong>5. Why is CLIP/SigLIP fast for production image search over millions of images?</strong></summary>

Dual encoders decouple image and text passes, letting you index precomputed image vectors in FAISS/HNSW and run only the text encoder at query time.
</details>

<details>
<summary><strong>6. True or False: Standard `torch.distributed.all_gather` preserves autograd gradients from remote GPUs automatically.</strong></summary>

False: standard `all_gather` detaches tensors, so the local slice must retain its autograd graph or use differentiable `all_gather`.
</details>

## References

- [Kipf & Welling (2017), *Semi-Supervised Classification with Graph Convolutional Networks*](https://arxiv.org/abs/1609.02907)
- [Dosovitskiy et al. (2020), *An Image is Worth 16x16 Words: Vision Transformers*](https://arxiv.org/abs/2010.11929)
- [Radford et al. (2021), *Learning Transferable Visual Models From Natural Language Supervision (CLIP)*](https://arxiv.org/abs/2103.00020)

## Summary

- **Dual-Encoder Alignment:** L2-normalized image and text encoders meet in a shared hypersphere scored by temperature-scaled cosine similarity.
- **InfoNCE vs. SigLIP:** Symmetric InfoNCE requires global batch softmax synchronization; SigLIP evaluates pairs independently via sigmoid + bias $b$.
- **Numerical & Distributed Hygiene:** Clamp $t \le 100$ and preserve local gradients across DDP `all_gather`.
- **Open-Vocabulary Serving:** Zero-shot prompt embeddings and offline ANN vector indexing turn multimodal encoders into low-latency classifiers and search engines.

[$\leftarrow$ Previous Module: Vision Transformers (ViT)](../05-vision-transformers-vit-patch-embeddings/README.md) | [Track Overview](../README.md) | [Next Module: Tabular Deep Learning: Entity Embeddings and FT-Transformer $\rightarrow$](../07-tabular-deep-learning-entity-embeddings-and-ft-transformer/README.md)
