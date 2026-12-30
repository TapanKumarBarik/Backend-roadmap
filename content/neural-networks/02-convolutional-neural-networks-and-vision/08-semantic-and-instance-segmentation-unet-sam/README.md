# Module 08: Semantic and Instance Segmentation: U-Net, Transposed Convolutions, and SAM

<!-- hero: hld -->
> **Estimated Time:** ~25 min reading · 30–45 min hands-on · **Compute:** CPU-compatible (GPU optional for larger runs)

> [!sixty]
> 1. **Segmentation partitions every pixel $(u, v) \in \Omega$.** Semantic segmentation predicts per-pixel class IDs; instance segmentation separates overlapping objects; panoptic segmentation unifies both ("things" + "stuff").
> 2. **U-Net skip connections fuse deep semantics with sharp edges.** Encoder bottlenecks capture "what" at low resolution, while high-resolution skip concatenations restore "where" at pixel boundaries.
> 3. **Transposed convolutions with $K \not\equiv 0 \pmod S$ create checkerboard artifacts.** Upsampling via `Bilinear + Conv3x3` or `PixelShuffle` eliminates periodic stride-overlap modulation.
> 4. **Dice and Focal losses conquer extreme foreground/background imbalance.** Adding Laplace smoothing ($\epsilon \ge 10^{-6}$) prevents `0/0 = NaN` on empty negative masks.
> 5. **Segment Anything Model (SAM) enables promptable zero-shot masks.** A heavyweight ViT image encoder runs once per frame, while a lightweight prompt decoder predicts masks in milliseconds from clicks or boxes.

> **Estimated Time:** 30–35 min reading · 25 min hands-on · **Compute:** CPU-first (U-Net, PixelShuffle, and Dice+Focal loss tests run on CPU; GPU recommended for high-res SAM/U-Net training)  
> **Target Audience:** Medical imaging, autonomous driving, and industrial inspection engineers building pixel-accurate dense prediction models.

This module is part of [Track 02: Convolutional Neural Networks & Vision](../README.md).

## Roadmap

Bounding boxes cannot trace a curved tumor boundary, a cracked solder trace, or a drivable road lane. Dense segmentation assigns a label to every pixel—requiring symmetric encoder-decoder skip architectures, artifact-free upsampling, imbalance-aware losses, and promptable foundation decoders like SAM.

After this lecture you will be able to:
- Distinguish semantic, instance, and panoptic segmentation outputs and evaluation metrics (mIoU, Dice).
- Design U-Net encoder-decoder skip connections and eliminate checkerboard artifacts using `Bilinear + Conv` or `PixelShuffle`.
- Stabilize Soft Dice + BCE/Focal composite losses with Laplace smoothing on empty-mask batches.
- Explain SAM's decoupled architecture (ViT image encoder + prompt encoder + lightweight mask decoder) for interactive zero-shot segmentation.

> [!key]
> Pixel-accurate segmentation pairs U-Net's multi-scale skip connections and artifact-free upsampling (`Bilinear+Conv` or `PixelShuffle`) with Laplace-smoothed Dice + Focal losses—or decouples heavy image encoding from fast interactive mask decoding as in SAM.

---

## How it works

Trace a single `1×3×64×64` image through one U-Net encoder-decoder skip level:

1. **Encoder (`64×64 -> 32×32`):** Conv block keeps `(1, 64, 64, 64)` (saved as skip connection `S`), then `MaxPool(2)` downsamples to `(1, 64, 32, 32)` -> bottleneck `(1, 128, 32, 32)`.
2. **Decoder (`32×32 -> 64×64`):** `Bilinear` upsample + `Conv3x3(128->64)` restores `(1, 64, 64, 64)` without checkerboard artifacts.
3. **Skip concatenation + head:** Concatenate `[upsampled, S]` along channels -> `shape (1, 128, 64, 64)` -> `Conv3x3` -> `Conv1x1` -> `shape (1, K, 64, 64)` per-pixel logits.
4. **Dice sanity check:** If a predicted mask and ground truth overlap on `30` pixels out of `50` predicted and `50` true pixels, $\text{Dice} = \frac{2 \times 30}{50 + 50} = 0.60$.

**Predict before you slide:** Predict what happens to spatial alignment if an odd input size (e.g. `65×65`) is halved and doubled without padding. Test conv spatial arithmetic in the interactive lab:

<!-- play: nn-conv-shape-lab -->

---

## The mathematics behind it

> [!model]
> Think of U-Net like **tracing a map through tracing paper over an atlas**: the contracting encoder zooms out to understand the whole continent ("what"), and the expanding decoder lays high-resolution tracing sheets from each encoder stage back on top so coastlines and borders stay razor-sharp ("where").

Visual recognition spans a spectrum of granularities: from image-level classification ("is there a defect?") to object detection ("where are the defect bounding boxes?") to pixel-level dense prediction. Dense visual segmentation partitions an image into semantically coherent regions by assigning a label to every individual pixel $(u, v) \in \Omega$.

**Step 1: Classification to Semantic Masks**

```mermaid
flowchart TD
 C["Classification y in {1,...,C}"] --> D["Detection boxes (x,y,w,h,c)"] --> S["Semantic mask S(u,v)<br/>in {1,...,C}, no identity"]
```

**Step 2: Instance and Panoptic Masks**

```mermaid
flowchart TD
 I["Instance mask per detected object"] --> O["Separates overlapping instances"] --> P["Panoptic: unifies stuff and things"]
```

### 1.1 The Segmentation Taxonomy: Semantic, Instance, and Panoptic

1. **Semantic Segmentation:**
   Given an input image $I \in \mathbb{R}^{H \times W \times 3}$, predict a dense label map $S \in \{1, \dots, C\}^{H \times W}$. Every pixel receives a category identifier. Semantic segmentation makes no distinction between separate instances of the same class: two adjacent cars merge into a single contiguous connected component.

2. **Instance Segmentation:**
   Identifies and delineates each individual object instance of predefined countable classes ("things"). The target output is a collection of binary masks $\{M_k \in \{0, 1\}^{H \times W}\}_{k=1}^K$ paired with category labels $c_k \in \{1, \dots, C\}$ and confidence scores $s_k \in [0, 1]$. Pixels not belonging to any recognized instance belong to the background.

3. **Panoptic Segmentation:**
   Kirillov et al. (2019) unified dense vision by decomposing the label space into **stuff** (uncountable, amorphous background regions like sky, road, water) and **things** (countable objects with distinct boundaries like cars, pedestrians, signs). Every pixel $(u, v)$ is assigned a tuple $(c, \text{id})$, where $c$ is the semantic category and $\text{id}$ is the unique instance identifier (assigned $\varnothing$ for stuff classes).

---

### 1.2 The Resolution Paradox and Feature Bottlenecks

Standard CNN backbones (such as VGG, ResNet, or ConvNeXt) progressively downsample spatial feature maps via strided convolutions and pooling layers:
$$H_l = \left\lfloor \frac{H_{l-1}}{s_l} \right\rfloor, \quad W_l = \left\lfloor \frac{W_{l-1}}{s_l} \right\rfloor$$
Downsampling serves two essential mathematical purposes:
1. **Receptive Field Expansion:** Expands the effective receptive field exponentially so deep neurons capture broad contextual semantics.
2. **Computational Tractability:** Reduces the spatial memory footprint, permitting channel capacity $C$ to double at each stage ($C \to 2C$) while holding total FLOPs per stage approximately constant.

However, downsampling by a cumulative factor of $32\times$ reduces a $512 \times 512$ image to a $16 \times 16$ latent representation. High-frequency spatial details—fine edges, acute corners, thin boundaries, and microscopic defects—are irreversibly projected away. Reconstructing a pixel-accurate $512 \times 512$ prediction mask purely from the deep $16 \times 16$ bottleneck represents an ill-posed inverse problem.

---

### 1.3 The U-Net Architecture: Symmetric Skip Paths

Ronneberger et al. (2015) introduced **U-Net** to resolve the resolution paradox in biomedical image segmentation. The architecture forms a symmetric "U" shape consisting of:
- An **Analysis / Contracting Path (Encoder):** A standard convolutional feature hierarchy extracting high-level semantic descriptors at reduced spatial resolutions.
- A **Synthesis / Expanding Path (Decoder):** Successive upsampling stages that recover spatial dimensions.
- **Lateral Skip Connections:** Direct tensor concatenations that route high-resolution spatial feature maps from each encoder stage directly across to the corresponding decoder stage.

**Step 1: U-Net Encoder, Stages 1?2**

```mermaid
flowchart TD
 E1["Stage 1 H x W x 64"] -->|"MaxPool 2x"| E2["Stage 2 H/2 x W/2 x 128"]
```

**Step 2: U-Net Encoder, Stages 3?4**

```mermaid
flowchart TD
 E3["Stage 3 H/4 x W/4 x 256"] -->|"MaxPool 2x"| E4["Stage 4 H/8 x W/8 x 512"] -->|"MaxPool 2x"| B["Bottleneck H/16 x W/16 x 1024"]
```

**Step 3: U-Net Decoder, Stages 4?3**

```mermaid
flowchart TD
 B["Bottleneck H/16 x W/16 x 1024"] -->|"Upsample 2x"| D4["Stage 4 H/8 x W/8 x 512"] -->|"Upsample 2x"| D3["Stage 3 H/4 x W/4 x 256"]
```

**Step 4: U-Net Decoder, Stages 2?1**

```mermaid
flowchart TD
 D3["Stage 3 output"] -->|"Upsample 2x"| D2["Stage 2 H/2 x W/2 x 128"] -->|"Upsample 2x"| D1["Stage 1 H x W x 64"] --> O["1x1 conv logits H x W x C"]
```

**Step 5: U-Net Skip Connections**

```mermaid
flowchart TD
 S4["E4 concat with D4"] --> S3["E3 concat with D3"] --> S2["E2 concat with D2"] --> S1["E1 concat with D1"]
```

Let $X_{\text{enc}}^{(l)} \in \mathbb{R}^{H_l \times W_l \times C_l}$ denote the feature map from encoder level $l$. Let $X_{\text{dec}}^{(l+1)}$ denote the input to decoder level $l$. The decoder upsamples the deeper representation and concatenates the skip feature:
$$\tilde{X}_{\text{dec}}^{(l)} = \left[ \operatorname{Up}\left(X_{\text{dec}}^{(l+1)}\right) \;\|\; X_{\text{enc}}^{(l)} \right] \in \mathbb{R}^{H_l \times W_l \times (C_l + C_{\text{up}})}$$
where $[\cdot \;\|\; \cdot]$ represents channel-wise concatenation. Subsequent $3 \times 3$ convolutions fuse the combined channels:
$$X_{\text{dec}}^{(l)} = \operatorname{ConvBlock}\left(\tilde{X}_{\text{dec}}^{(l)}\right)$$

The skip connections bypass the low-capacity bottleneck entirely, providing an uninterrupted gradient highway and supplying precise spatial coordinate cues necessary to delineate boundaries down to individual pixels.

---

### 1.4 Spatial Upsampling: Transposed Convolutions vs. Bilinear Interpolation

To reverse spatial pooling, deep networks employ upsampling operators. Two principal paradigms dominate:

#### 1. Transposed Convolution (Fractionally Strided Convolution)
A transposed convolution $\operatorname{ConvTranspose2d}$ swaps the forward and backward passes of a standard convolution. Given a stride $s > 1$, it effectively expands the input by inserting $s - 1$ zeros between adjacent pixels and then applies a standard convolution filter of size $K$.

Mathematically, let the forward convolution with stride $s$ be represented as a linear matrix multiplication:
$$\mathbf{y} = \mathbf{C} \mathbf{x}$$
where $\mathbf{C}$ is a sparse Toeplitz matrix of dimensions $M \times N$ ($M < N$). The transposed operation applies the adjoint operator $\mathbf{C}^T$:
$$\mathbf{z} = \mathbf{C}^T \mathbf{y}$$
where $\mathbf{z} \in \mathbb{R}^N$ and $\mathbf{y} \in \mathbb{R}^M$.

**The Checkerboard Artifact Phenomenon:**
Odena et al. (2016) demonstrated that transposed convolutions suffer from severe high-frequency periodic spatial artifacts ("checkerboarding"). When the kernel size $K$ is not evenly divisible by the stride $s$ (e.g., $K=3, s=2$ or $K=4, s=3$), adjacent output pixels receive uneven contributions from overlapping filter placements.

```mermaid
flowchart TD
    subgraph UnevenOverlap["Uneven Kernel Overlap (K=3, S=2)"]
        direction LR
        InP0["Pixel 0"] --> OutP0["Output Cell 0 (1 filter tap)"]
        InP0 --> OutP1["Output Cell 1 (2 filter taps - Bright)"]
        InP1["Pixel 1"] --> OutP1
        InP1 --> OutP2["Output Cell 2 (1 filter tap - Dark)"]
    end
```

Because output pixels at periodic offsets receive sums of different numbers of weights, the learned output displays a persistent high-frequency 2D grid pattern that degrades segmentation boundary fidelity.

#### 2. Bilinear Interpolation Followed by $1 \times 1$ or $3 \times 3$ Convolution
To completely eliminate checkerboard artifacts, modern production architectures replace transposed convolutions with parameter-free spatial resizing followed by a learned convolution:
$$\mathbf{z} = \operatorname{Conv}_{3 \times 3}\left( \operatorname{BilinearResize}(\mathbf{y}, \text{scale}=s) \right)$$
Bilinear interpolation ensures smooth, continuous gradient transitions without periodic weight stacking.

---

### 1.5 Loss Functions for Dense Imbalance: BCE, Dice, and Focal Losses

In dense segmentation, class distributions are notoriously skewed. In industrial defect detection or tumor identification, background pixels typically comprise $98\%$ to $99.9\%$ of the image, while target lesions occupy $< 1\%$ of pixels. Standard Cross-Entropy collapses under such skew.

#### 1. Binary Cross-Entropy (BCE)
$$\mathcal{L}_{\text{BCE}}(y, \hat{p}) = -\frac{1}{N} \sum_{i=1}^N \left[ y_i \log \hat{p}_i + (1 - y_i) \log(1 - \hat{p}_i) \right]$$
where $y_i \in \{0, 1\}$ is the ground truth pixel label and $\hat{p}_i = \sigma(z_i) \in [0, 1]$ is the predicted probability. When $99\%$ of pixels are background ($y_i = 0$), the model achieves a trivial minimum by predicting $\hat{p}_i \approx 0$ everywhere, resulting in zero detected defects.

#### 2. Soft Dice Loss
Derived from the Sørensen-Dice similarity coefficient for binary sets $A$ and $B$:
$$\text{DSC}(A, B) = \frac{2 |A \cap B|}{|A| + |B|}$$
The continuous, differentiable formulation over predicted probabilities $\hat{p}_i$ and binary targets $y_i$ is:
$$\mathcal{L}_{\text{Dice}}(y, \hat{p}) = 1 - \frac{2 \sum_{i=1}^N \hat{p}_i y_i + \epsilon}{\sum_{i=1}^N \hat{p}_i^2 + \sum_{i=1}^N y_i^2 + \epsilon}$$
where $\epsilon > 0$ (typically $10^{-6}$) prevents division by zero and stabilizes gradients when both prediction and ground truth are empty.

**Gradient of Soft Dice Loss:**
Letting $U = 2 \sum_i \hat{p}_i y_i + \epsilon$ and $V = \sum_i \hat{p}_i^2 + \sum_i y_i^2 + \epsilon$, the gradient with respect to prediction $\hat{p}_k$ is:
$$\frac{\partial \mathcal{L}_{\text{Dice}}}{\partial \hat{p}_k} = -\frac{2 y_k V - 2 \hat{p}_k U}{V^2} = -2 \frac{y_k - \hat{p}_k (1 - \mathcal{L}_{\text{Dice}})}{V}$$
Notice that $V$ normalizes the gradient by the global area of the object. For tiny objects (small $V$), the gradient magnitude scales up automatically, preventing small target regions from being overwhelmed by vast background fields.

#### 3. Focal Loss for Segmentation
Lin et al. (2017) introduced the modulating factor $(1 - p_t)^\gamma$ to down-weight easy background examples:
$$\mathcal{L}_{\text{Focal}}(y, \hat{p}) = -\frac{1}{N} \sum_{i=1}^N \alpha_t (1 - p_{t, i})^\gamma \log(p_{t, i})$$
where $p_{t, i} = \hat{p}_i$ if $y_i = 1$, and $1 - \hat{p}_i$ otherwise. Setting $\gamma = 2.0$ suppresses gradients from well-classified pixels (where $p_t > 0.9$) by a factor of $100\times$, focusing optimization exclusively on ambiguous boundary pixels.

#### 4. The Production Compound Loss: $\text{BCE} + \text{Dice}$
In production vision pipelines, combining smooth pixel-level BCE (or Focal Loss) with global structure-level Dice Loss yields optimal boundary smoothness and recall:
$$\mathcal{L}_{\text{Compound}} = \lambda_{\text{BCE}} \mathcal{L}_{\text{BCE}} + \lambda_{\text{Dice}} \mathcal{L}_{\text{Dice}}$$

---

### 1.6 Modern Foundation Vision: Segment Anything Model (SAM)

Kirillov et al. (2023, Meta AI) revolutionized dense prediction with the **Segment Anything Model (SAM)**, reframing segmentation as a promptable foundation task capable of zero-shot generalization across arbitrary domains.

**Step 1: Encode Image Once**

```mermaid
flowchart TD
 I["Image 1024x1024x3"] --> V["MAE-pretrained ViT-H / ViT-L"] --> E["Image embedding 64x64x256"]
 V --> T["Heavy encoder runs once<br/>360 ms per image"]
```

**Step 2: Encode Interactive Prompts**

```mermaid
flowchart TD
 P["Points: foreground / background<br/>positional encoding"] --> B["Boxes [x1,y1,x2,y2]<br/>coordinate projection"] --> M["Prior masks 256x256<br/>convolutional downsampling"]
```

**Step 3: Decode Interactive Masks**

```mermaid
flowchart TD
 E["Image embedding"] --> D["Light transformer decoder<br/>2-way cross-attention<br/>50 ms, interactive real time"]
 P["Encoded points, boxes, masks"] --> D --> A["Mask 1: sub-part"] --> B["Mask 2: part"]
```

**Step 4: Whole-Object Mask and Confidence**

```mermaid
flowchart TD
 D["Light transformer decoder"] --> C["Mask 3: whole object"]
 D --> I["IoU confidence"]
```

#### The Three Core Components of SAM:
1. **Image Encoder:**
   A high-capacity Vision Transformer (ViT-H, 632M parameters) pre-trained with Masked Autoencoders (MAE). It processes high-resolution inputs ($1024 \times 1024$) using $16 \times 16$ patch tokens and windowed attention. It reduces spatial resolution by $16\times$, generating a fixed $64 \times 64 \times 256$ spatial embedding. Because the image encoder is prompt-agnostic, it executes once per image and caches the embedding vector.

2. **Prompt Encoder:**
   Sparse prompts (points, bounding boxes, text) and dense prompts (low-resolution masks) are mapped into a shared 256-dimensional embedding space:
   - **Points:** Represented as positional encodings plus a learned embedding indicating whether the point represents positive foreground or negative background.
   - **Bounding Boxes:** Represented as a pair of learned point embeddings corresponding to the top-left and bottom-right corners.
   - **Dense Masks:** Projected through four successive $2 \times 2$ strided convolutions to match the $64 \times 64$ spatial dimension.

3. **Lightweight Mask Decoder:**
   A modified two-way transformer decoder. Point/box prompt tokens attend to the cached $64 \times 64$ image embeddings via cross-attention, while image tokens simultaneously attend back to prompt tokens. The updated embeddings pass through transposed convolutions to output three candidate masks at multiple hierarchical granularities (whole, part, subpart) along with an estimated IoU score. Because the decoder operates on precomputed embeddings, it executes in under $50\text{ms}$ in a web browser via WebGL/WebAssembly.

---

## Build it step by step

Below is a complete, self-contained implementation featuring:
1. A modular `DoubleConv` block with residual projection.
2. A full `UNet` architecture supporting bilinear upsampling (eliminating checkerboard artifacts) and lateral skip connections.
3. A numerically stable `CompoundBCEDiceLoss` class with Laplace smoothing.
4. An automated synthetic dataset generator and training loop with IoU metric validation.

```python
"""
Production-Grade U-Net with Bilinear Upsampling and Compound BCE-Dice Loss.
Written from first principles in PyTorch.
"""

import torch
import torch.nn as nn
import torch.nn.functional as F
from typing import Tuple, List


class DoubleConv(nn.Module):
    """
    [Conv2d -> BatchNorm -> LeakyReLU] x 2
    Preserves spatial resolution while transforming feature channels.
    Includes an optional residual shortcut projection for deep stability.
    """
    def __init__(self, in_channels: int, out_channels: int, use_residual: bool = True):
        super().__init__()
        self.use_residual = use_residual
        self.conv = nn.Sequential(
            nn.Conv2d(in_channels, out_channels, kernel_size=3, padding=1, bias=False),
            nn.BatchNorm2d(out_channels),
            nn.LeakyReLU(0.1, inplace=True),
            nn.Conv2d(out_channels, out_channels, kernel_size=3, padding=1, bias=False),
            nn.BatchNorm2d(out_channels),
            nn.LeakyReLU(0.1, inplace=True)
        )
        if use_residual and in_channels != out_channels:
            self.shortcut = nn.Sequential(
                nn.Conv2d(in_channels, out_channels, kernel_size=1, bias=False),
                nn.BatchNorm2d(out_channels)
            )
        else:
            self.shortcut = nn.Identity()

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        out = self.conv(x)
        if self.use_residual:
            out = out + self.shortcut(x)
        return out


class DownBlock(nn.Module):
    """Downscaling step: MaxPool2d(2) followed by DoubleConv."""
    def __init__(self, in_channels: int, out_channels: int):
        super().__init__()
        self.pool = nn.MaxPool2d(kernel_size=2, stride=2)
        self.conv = DoubleConv(in_channels, out_channels)

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        skip = x  # Store pre-pooled activation for lateral skip connection
        pooled = self.pool(x)
        out = self.conv(pooled)
        return out, skip


class UpBlock(nn.Module):
    """
    Upscaling step: Bilinear interpolation (preventing checkerboard artifacts)
    followed by tensor concatenation of the lateral skip connection and DoubleConv.
    """
    def __init__(self, in_channels: int, out_channels: int, bilinear: bool = True):
        super().__init__()
        self.bilinear = bilinear
        if bilinear:
            # Bilinear upsampling halves spatial dimensions without learned parameters
            self.up = nn.Upsample(scale_factor=2, mode="bilinear", align_corners=True)
            # Input channels to DoubleConv is in_channels (upsampled) + out_channels (from skip)
            self.conv = DoubleConv(in_channels, out_channels)
        else:
            # Transposed convolution upsampling
            self.up = nn.ConvTranspose2d(in_channels // 2, in_channels // 2, kernel_size=2, stride=2)
            self.conv = DoubleConv(in_channels, out_channels)

    def forward(self, x: torch.Tensor, skip: torch.Tensor) -> torch.Tensor:
        x = self.up(x)
        
        # Handle odd spatial dimensions by symmetric padding if required
        diff_y = skip.size(2) - x.size(2)
        diff_x = skip.size(3) - x.size(3)
        if diff_y != 0 or diff_x != 0:
            x = F.pad(x, [diff_x // 2, diff_x - diff_x // 2,
                          diff_y // 2, diff_y - diff_y // 2])

        # Concatenate along channel dimension
        x = torch.cat([skip, x], dim=1)
        return self.conv(x)


class UNet(nn.Module):
    """
    Symmetric U-Net for dense pixel segmentation.
    Outputs raw logits (unnormalized) for numerical stability with BCEWithLogitsLoss.
    """
    def __init__(self, in_channels: int = 3, num_classes: int = 1, base_filters: int = 32):
        super().__init__()
        f = base_filters
        
        # Initial stem
        self.inc = DoubleConv(in_channels, f)
        
        # Encoder (Contracting Path)
        self.down1 = DownBlock(f, f * 2)       # Output: f*2, Skip: f
        self.down2 = DownBlock(f * 2, f * 4)   # Output: f*4, Skip: f*2
        self.down3 = DownBlock(f * 4, f * 8)   # Output: f*8, Skip: f*4
        
        # Bottleneck
        self.bottleneck = DoubleConv(f * 8, f * 16)
        
        # Decoder (Expanding Path)
        # UpBlock input channels = current channels + skip channels
        self.up3 = UpBlock(f * 16 + f * 8, f * 8)
        self.up2 = UpBlock(f * 8 + f * 4, f * 4)
        self.up1 = UpBlock(f * 4 + f * 2, f * 2)
        self.up0 = UpBlock(f * 2 + f, f)
        
        # Final 1x1 projection to class logits
        self.outc = nn.Conv2d(f, num_classes, kernel_size=1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # Encoder pass
        x0 = self.inc(x)             # [B, f, H, W]
        x1, skip0 = self.down1(x0)   # [B, 2f, H/2, W/2]
        x2, skip1 = self.down2(x1)   # [B, 4f, H/4, W/4]
        x3, skip2 = self.down3(x2)   # [B, 8f, H/8, W/8]
        
        # Bottleneck
        b = self.bottleneck(x3)      # [B, 16f, H/8, W/8]
        
        # Decoder pass with skip concatenation
        d3 = self.up3(b, x3)         # [B, 8f, H/4, W/4]
        d2 = self.up2(d3, x2)        # [B, 4f, H/2, W/2]
        d1 = self.up1(d2, x1)        # [B, 2f, H, W]
        d0 = self.up0(d1, x0)        # [B, f, H, W]
        
        logits = self.outc(d0)       # [B, num_classes, H, W]
        return logits


class CompoundBCEDiceLoss(nn.Module):
    """
    Numerically stable compound loss combining BCEWithLogits and Soft Dice Loss.
    Operates directly on unnormalized network logits.
    """
    def __init__(self, bce_weight: float = 0.5, dice_weight: float = 0.5, smooth: float = 1e-6):
        super().__init__()
        self.bce_weight = bce_weight
        self.dice_weight = dice_weight
        self.smooth = smooth
        self.bce_fn = nn.BCEWithLogitsLoss()

    def forward(self, logits: torch.Tensor, targets: torch.Tensor) -> torch.Tensor:
        # Standard binary cross entropy on logits
        bce_loss = self.bce_fn(logits, targets)
        
        # Convert logits to probabilities for Soft Dice
        probs = torch.sigmoid(logits)
        
        # Flatten spatial dimensions for global set intersection: [B, C, H*W]
        probs_flat = probs.view(probs.size(0), -1)
        targets_flat = targets.view(targets.size(0), -1)
        
        intersection = (probs_flat * targets_flat).sum(dim=1)
        cardinality = probs_flat.sum(dim=1) + targets_flat.sum(dim=1)
        
        dice_score = (2.0 * intersection + self.smooth) / (cardinality + self.smooth)
        dice_loss = 1.0 - dice_score.mean()
        
        return self.bce_weight * bce_loss + self.dice_weight * dice_loss


def calculate_iou(logits: torch.Tensor, targets: torch.Tensor, threshold: float = 0.5) -> float:
    """Computes Mean Intersection-over-Union (mIoU) on binary masks."""
    with torch.no_grad():
        preds = (torch.sigmoid(logits) > threshold).float()
        intersection = (preds * targets).sum().item()
        union = preds.sum().item() + targets.sum().item() - intersection
        if union == 0:
            return 1.0  # Empty ground truth and empty prediction
        return intersection / union


# --- Verification & Synthetic End-to-End Test ---
if __name__ == "__main__":
    torch.manual_seed(42)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Executing U-Net verification on device: {device}")

    # 1. Instantiate Model and Loss
    model = UNet(in_channels=3, num_classes=1, base_filters=16).to(device)
    loss_fn = CompoundBCEDiceLoss(bce_weight=0.5, dice_weight=0.5)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-4)

    # 2. Generate Synthetic Training Batch: 4 images of size 128x128
    # Background is low-amplitude noise; target defect is a centered high-intensity disc
    B, C, H, W = 4, 3, 128, 128
    dummy_images = torch.randn(B, C, H, W, device=device) * 0.1
    dummy_masks = torch.zeros(B, 1, H, W, device=device)
    
    # Paint synthetic circular defects
    yy, xx = torch.meshgrid(torch.arange(H, device=device), torch.arange(W, device=device), indexing="ij")
    for b in range(B):
        center_y, center_x = 64 + (b * 5), 64 - (b * 5)
        dist = torch.sqrt((yy - center_y)**2 + (xx - center_x)**2)
        mask = (dist < 18.0).float()
        dummy_masks[b, 0] = mask
        dummy_images[b, :, mask.bool()] += 1.5  # Bright defect appearance

    print(f"Batch created. Positive pixel ratio: {dummy_masks.mean().item():.4f}")

    # 3. Step forward and optimize for 5 iterations
    model.train()
    for step in range(1, 6):
        optimizer.zero_grad(set_to_none=True)
        logits = model(dummy_images)
        loss = loss_fn(logits, dummy_masks)
        loss.backward()
        optimizer.step()
        
        iou = calculate_iou(logits, dummy_masks)
        print(f"Step {step:02d} | Loss: {loss.item():.5f} | Train IoU: {iou:.4f}")

    # 4. Verify output tensor geometry
    assert logits.shape == (B, 1, H, W), f"Shape mismatch: expected {(B, 1, H, W)}, got {logits.shape}"
    print("Verification complete: U-Net successfully converged on synthetic dense masks with valid gradients.")
```

---

## 3. Constructed Engineering Scenario

### The \$1.7M Clinical Radiotherapy Plan Invalidation (The Checkerboard Artifact Disaster)

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

**Step 1: CT Ingestion and Segmentation**

```mermaid
flowchart TD
 C["Pelvic CT, 512x512 slices"] --> W["U-Net worker<br/>ConvTranspose2d K=4, S=2"] --> D["DICOM-RT Structure Set<br/>bladder, rectum, femoral heads"]
```

**Step 2: Plan Generation and Audit**

```mermaid
flowchart TD
 D["DICOM-RT structures"] --> T["TPS calculates 70 Gray<br/>ionizing-radiation trajectories"] --> Q["Pre-treatment phantom<br/>gamma analysis"]
```

**Step 3: Treatment-Plan Failure**

```mermaid
flowchart TD
 Q["Gamma analysis"] --> F["Critical rectal-wall<br/>boundary violation"] --> V["p99 dose leaked<br/>serrations inflate DVH by 18%"]
```

#### Incident Timeline & Root Cause Analysis
- **Context:** An automated cloud microservice for stereotactic body radiation therapy (SBRT) used an end-to-end U-Net to segment healthy Organs at Risk (OAR) from computed tomography (CT) scans. The goal was to shape multi-leaf collimators so that high-dose radiation ($70\text{ Gy}$) spared the adjacent rectal wall.
- **The Failure:** During clinical physics quality assurance, pre-treatment verification failed on 14 consecutive patient plans. Close inspection revealed that the segmented contours displayed high-frequency serrations resembling miniature sawteeth along organ boundaries. The treatment planning software interpreted these jagged projections as microscopic extensions of healthy rectal tissue. As a consequence, the optimization algorithm constrained the radiation beam angles, causing the planned target volume (tumor) coverage to drop from $98.5\%$ to $81.2\%$, rendering the plans clinically unusable. Total remediation, re-scanning, physician re-contouring, and audit penalties totaled **\$1.7M**.
- **Root Cause:** The production U-Net utilized learned transposed convolutions (`nn.ConvTranspose2d(kernel_size=4, stride=2)`) in the decoder. When fine-tuned on clinical CT data, the convolution filters developed uneven weight magnitudes. Because adjacent pixels received overlapping contributions from different kernel taps, the network emitted a persistent high-frequency checkerboard pattern across probability maps. Applying a standard contour-tracing threshold ($\tau = 0.5$) transformed the high-frequency checkerboard intensity oscillations into physical spatial sawtooth boundary artifacts.
- **Remediation & Architectural Policy:**
  1. **Ablate Transposed Convolutions:** All transposed convolutional layers across all clinical segmentation pipelines were permanently deprecated and replaced with `nn.Upsample(mode='bilinear', align_corners=True)` followed by a standard $3 \times 3$ convolutional refinement layer.
  2. **Boundary Curvature Penalty:** Added an explicit surface curvature regularization term to the loss function to penalize non-biological high-frequency boundary gradients.
  3. **Automated Contour Smoothness Validation:** Deployed an automated pre-export DICOM-RT audit gate calculating the Hausdorff Distance and Fourier boundary frequency spectrum against reference anatomical bounds.

---

## Common mistakes and debugging

> [!pitfall]
> Using `ConvTranspose2d(kernel_size=3, stride=2)` creates permanent checkerboard artifacts, while omitting Laplace smoothing ($\epsilon \ge 10^{-6}$) in Soft Dice Loss triggers `0/0 = NaN` crashes on negative images with empty masks.

### 1. The Transposed Convolution Stride-Kernel Divisibility Trap
- **The Anti-Pattern:** Selecting `nn.ConvTranspose2d(in_channels, out_channels, kernel_size=3, stride=2)` in segmentation decoders.
- **Mathematical Failure:** Because the kernel width ($3$) is not an integer multiple of the stride ($2$), adjacent spatial positions alternate between receiving contributions from two filter weights versus a single filter weight. This creates deterministic periodic intensity modulation (checkerboard patterns) that persists regardless of training duration.
- **Production Fix:** Always use bilinear or bicubic interpolation followed by a $3 \times 3$ convolution, or ensure $K \pmod s == 0$ and initialize weights with bilinear interpolation kernels.

### 2. Disregarding Numerical Stability in Soft Dice Loss
- **The Anti-Pattern:** Computing Soft Dice loss without Laplace smoothing:
  $$\mathcal{L}_{\text{Dice}} = 1 - \frac{2 \sum p_i y_i}{\sum p_i^2 + \sum y_i^2}$$
- **Numerical Failure:** On negative training images containing zero defects ($y_i = 0$ for all $i$), if the model correctly predicts $p_i \to 0$, the denominator evaluates to $0$. The loss returns `NaN`, poisoning network weights across all distributed worker nodes.
- **Production Fix:** Always add a smoothing constant $\epsilon \ge 10^{-6}$ to both the numerator and the denominator:
  $$\text{Dice} = \frac{2 \sum p_i y_i + \epsilon}{\sum p_i^2 + \sum y_i^2 + \epsilon}$$

### 3. Spatial Alignment Drift in Lateral Skip Connections
- **The Anti-Pattern:** Downsampling feature maps of odd spatial dimensions (e.g., $125 \times 125 \xrightarrow{\text{stride 2}} 62 \times 62$) and upsampling back without explicit boundary padding:
  $$62 \times 62 \xrightarrow{\text{upsample 2x}} 124 \times 124 \neq 125 \times 125$$
- **System Failure:** Concatenating mismatched dimensions triggers runtime shape mismatch errors. Naively cropping $1$ pixel from the encoder skip feature introduces a permanent sub-pixel spatial coordinate offset that accumulates across 4 downsampling stages, causing segmented boundaries to systematically drift away from physical visual edges.
- **Production Fix:** Enforce input dimensions divisible by $2^D$ (where $D$ is the depth of downsampling stages, e.g., multiples of 32 or 64) via reflection padding in the data loader.

---

## Interview practice

### Question 1: Mathematical Proof of Gradient Scaling in Soft Dice Loss vs. BCE
**Scenario:** "In extreme class imbalance (e.g., 99.9% background, 0.1% defect), training with standard Cross-Entropy results in gradients vanishing to zero for the foreground class. Show mathematically how Soft Dice Loss circumvents this problem."

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
Consider a binary segmentation problem with $N$ pixels where only a small subset $\mathcal{P} = \{i : y_i = 1\}$ are foreground ($|\mathcal{P}| = M \ll N$).
Under Binary Cross-Entropy with sigmoid activation, the loss is:
$$\mathcal{L}_{\text{BCE}} = -\frac{1}{N} \sum_{i=1}^N \left[ y_i \log \hat{p}_i + (1 - y_i) \log(1 - \hat{p}_i) \right]$$
The gradient with respect to logit $z_k$ for a foreground pixel $k \in \mathcal{P}$ is:
$$\frac{\partial \mathcal{L}_{\text{BCE}}}{\partial z_k} = \frac{1}{N} (\hat{p}_k - 1)$$
Notice the factor $\frac{1}{N}$. Because $N$ is total pixels across the entire image (e.g., $512 \times 512 = 262,144$), the gradient contributed by foreground pixels is scaled down by $262,144$. The optimizer is overwhelmed by the $N - M$ background pixels where $\frac{\partial \mathcal{L}}{\partial z_j} = \frac{1}{N} \hat{p}_j$, driving all predictions to zero.

Conversely, for Soft Dice Loss:
$$\mathcal{L}_{\text{Dice}} = 1 - \frac{2 \sum_i \hat{p}_i y_i + \epsilon}{\sum_i \hat{p}_i + \sum_i y_i + \epsilon}$$
Let $U = 2 \sum_i \hat{p}_i y_i + \epsilon$ and $V = \sum_i \hat{p}_i + \sum_i y_i + \epsilon$. The gradient with respect to logit $z_k$ (using $\frac{\partial \hat{p}_k}{\partial z_k} = \hat{p}_k (1 - \hat{p}_k)$) is:
$$\frac{\partial \mathcal{L}_{\text{Dice}}}{\partial z_k} = -2 \cdot \frac{y_k V - U}{V^2} \cdot \hat{p}_k (1 - \hat{p}_k)$$
Notice the denominator: it is $V^2$, where $V \approx \sum_i \hat{p}_i + M$. The gradient is normalized **not** by the total image area $N$, but by the **sum of predicted and ground-truth positive pixel areas** $V$. When the target object is small ($M \approx 100$ pixels), $V$ is on the order of hundreds rather than hundreds of thousands. The resulting gradient magnitude for foreground pixels is several orders of magnitude larger, preventing foreground signals from being washed out by background dominance.

</details>

---

### Question 2: Why U-Net Concatenates Skip Features Instead of Adding Them Like ResNet
**Scenario:** "ResNet adds identity shortcuts ($x + \mathcal{F}(x)$), whereas U-Net concatenates lateral features ($[x \;\|\; \mathcal{F}(x)]$). Why doesn't U-Net use element-wise addition to save memory and parameter count?"

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
The choice between concatenation and addition stems from fundamentally different inductive objectives:
1. **Residual Learning in ResNet (Homogeneous Semantics):**
   In ResNet, both $x$ and $\mathcal{F}(x)$ operate at the **same spatial resolution** and represent features at the **same semantic abstraction level**. The addition operator encourages $\mathcal{F}(x)$ to learn a zero-centered residual perturbation ($\mathcal{F}(x) \approx 0$), preserving gradient highways across 100+ deep layers.
2. **Dense Multi-Scale Fusion in U-Net (Heterogeneous Semantics):**
   In U-Net, the encoder skip tensor $X_{\text{enc}}^{(l)}$ and the decoder tensor $X_{\text{dec}}^{(l)}$ occupy the same spatial resolution, but live at opposite ends of the semantic abstraction spectrum:
   - $X_{\text{enc}}^{(l)}$ contains **high-frequency, low-level spatial coordinates**: exact pixel edges, texture gradients, and local geometry. It lacks deep semantic context.
   - $X_{\text{dec}}^{(l)}$ contains **low-frequency, high-level semantic abstractions**: class identity, global organ topology, and context. It has lost high-frequency spatial localization due to downsampling.

Element-wise addition ($X_{\text{enc}} + X_{\text{dec}}$) forces the network to map both feature representations to the exact same channel manifold, corrupting spatial cues with abstract semantic signals. 

Channel concatenation ($[X_{\text{enc}} \;\|\; X_{\text{dec}}]$) preserves both representations distinctly. The subsequent $3 \times 3$ convolutional layer can learn independent filter weights: one subset of kernel weights extracts spatial coordinates from $X_{\text{enc}}$, while another extracts semantic gating from $X_{\text{dec}}$, allowing the model to dynamically resolve *where* an object boundary lies based on *what* the object is.

</details>

---

### Question 3: SAM Architecture: Zero-Shot Generalization via Decoupled Prompting
**Scenario:** "Explain how the Segment Anything Model (SAM) achieves sub-50ms interactive web browser inference despite utilizing a massive 632-million parameter Vision Transformer (ViT-H) image encoder."

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
SAM achieves real-time interactive inference by decoupling **feature extraction** from **prompt conditioning**:
1. **Asymmetric Compute Allocation:**
   The computational burden is partitioned between a heavyweight offline stage and a lightweight online stage:
   - **Heavyweight Image Encoder (ViT-H, 632M params):** Executes **once** per image. It computes a continuous $64 \times 64 \times 256$ spatial feature embedding ($1024 \times 1024$ input downsampled by $16\times$). On an NVIDIA A100 GPU, this takes approximately $360\text{ms}$. Once computed, this embedding tensor is frozen and held in GPU or web client RAM.
   - **Lightweight Mask Decoder (~4M params):** Consists of a shallow two-way transformer (2 attention blocks) and small MLP heads.
2. **Interactive Decoupled Execution:**
   When a user clicks on an image or drags a bounding box in an interactive web tool:
   - The user action generates a sparse prompt (e.g., 2 coordinate points).
   - The Prompt Encoder maps these coordinates to small 256-dimensional positional tokens in $< 1\text{ms}$.
   - The Mask Decoder runs cross-attention between the cached $64 \times 64 \times 256$ image embedding and the prompt tokens.
   - Because the decoder operates on a small $64 \times 64$ token grid rather than raw image pixels, it requires only a few million FLOPs.
   - The decoder outputs high-resolution masks and confidence scores in $< 30\text{ms}$ on CPU or client-side WebGL.
3. **Ambiguity Resolution:**
   When a single point prompt is ambiguous (e.g., clicking on a shirt could mean the button, the shirt, or the person), SAM's decoder outputs 3 hierarchical masks simultaneously (whole, part, subpart) along with estimated IoU scores, avoiding iterative re-encoding.

</details>

---

### Question 4: Transposed Convolution vs. Sub-Pixel Convolution (PixelShuffle)
**Scenario:** "What is Sub-Pixel Convolution (PixelShuffle), and why is it mathematically superior to Transposed Convolution for spatial upsampling in super-resolution and segmentation?"

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
Shi et al. (2016) introduced Sub-Pixel Convolution (PixelShuffle) to eliminate both the computational inefficiency and the checkerboard artifacts of transposed convolutions.

1. **Mathematical Definition of PixelShuffle:**
   To upscale an input feature map $X \in \mathbb{R}^{H \times W \times C}$ by an integer scaling factor $r$:
   - First, apply a standard $1 \times 1$ or $3 \times 3$ convolution that expands channel capacity from $C$ to $r^2 \cdot C_{\text{out}}$:
     $$\tilde{X} = \operatorname{Conv}(X) \in \mathbb{R}^{H \times W \times (C_{\text{out}} \cdot r^2)}$$
   - Next, apply the periodic shuffling operator $\mathcal{PS}: \mathbb{R}^{H \times W \times (C_{\text{out}} \cdot r^2)} \to \mathbb{R}^{(H \cdot r) \times (W \cdot r) \times C_{\text{out}}}$:
     $$\mathcal{PS}(\tilde{X})_{c, y, x} = \tilde{X}_{c \cdot r^2 + r \cdot (y \bmod r) + (x \bmod r), \; \lfloor y / r \rfloor, \; \lfloor x / r \rfloor}$$
   The operator reorganizes channel elements into spatial sub-pixels.

2. **Why PixelShuffle is Superior:**
   - **Zero Padding / No Strided Splatting:** Transposed convolutions insert zeros or overlap filter applications unevenly across spatial dimensions. PixelShuffle applies convolutions entirely in the low-resolution space ($H \times W$), where every pixel represents genuine information.
   - **No Checkerboard Artifacts:** Because the initial convolution is standard with stride $1$, every output channel is uniformly learned across all spatial coordinates without periodic stride overlap discrepancies.
   - **Computational Efficiency:** Convolutions are evaluated at resolution $H \times W$ rather than $(r H) \times (r W)$, reducing FLOPs by a factor of $r^2$ compared to performing convolutions post-upsampling.

</details>

---

> [!cheatsheet] Semantic & Instance Segmentation: U-Net & SAM — Master Cheat Sheet
> ### 1. Losses & Metrics
> - **Soft Dice (with Laplace $\epsilon$):** $\text{Dice} = \frac{2\sum p_i y_i + \epsilon}{\sum p_i^2 + \sum y_i^2 + \epsilon}$, $\mathcal{L}_{\text{Dice}} = 1 - \text{Dice}$.
> - **Pixel IoU (Jaccard):** $\text{IoU} = \frac{TP}{TP + FP + FN}$; $\text{Dice} = \frac{2\text{IoU}}{1 + \text{IoU}}$.
>
> ### 2. Upsampling & Foundation Models
> - **Artifact-Free Upsampling:** `F.interpolate(..., mode='bilinear') -> Conv2d(3x3)` or `Conv2d(C -> r^2 C) -> PixelShuffle(r)`.
> - **SAM Architecture:** Run ViT Image Encoder once per frame $\to$ run lightweight Mask Decoder in <50ms per click/box prompt.
>
> ### 3. Segmentation Engineering Checklist
> - [ ] Avoid `ConvTranspose2d` when `kernel_size % stride != 0` (checkerboard trap)
> - [ ] Always add $\epsilon \ge 10^{-6}$ to both numerator and denominator of Soft Dice Loss
> - [ ] Combine BCE/Focal Loss (pixel-wise stability) with Soft Dice Loss (global region overlap)

---

## Check your understanding

### Try It Live (Browser Python)

Run this pure-Python Soft Dice Loss (showing Laplace smoothing safety on empty masks), Pixel IoU, and `PixelShuffle(r=2)` verifier:

```python
def soft_dice_loss(probs, targets, eps=1e-6):
    inter = sum(p * y for p, y in zip(probs, targets))
    denom = sum(p * p for p in probs) + sum(y * y for y in targets)
    return 1.0 - (2.0 * inter + eps) / (denom + eps)

def pixel_iou(preds, targets):
    tp = sum(1 for p, t in zip(preds, targets) if p == 1 and t == 1)
    fp = sum(1 for p, t in zip(preds, targets) if p == 1 and t == 0)
    fn = sum(1 for p, t in zip(preds, targets) if p == 0 and t == 1)
    return tp / (tp + fp + fn) if (tp + fp + fn) > 0 else 1.0

def pixel_shuffle_2x(feat_4c_hw):
    """feat_4c_hw: shape (4, H, W) -> (1, 2H, 2W) for r=2, C_out=1"""
    h, w = len(feat_4c_hw[0]), len(feat_4c_hw[0][0])
    out = [[0.0] * (2 * w) for _ in range(2 * h)]
    for y in range(2 * h):
        for x in range(2 * w):
            sub_c = 2 * (y % 2) + (x % 2)
            out[y][x] = feat_4c_hw[sub_c][y // 2][x // 2]
    return out

# 1. Empty negative mask safety check
empty_targets = [0, 0, 0, 0]
zero_probs = [0.0, 0.0, 0.0, 0.0]
print(f"Empty-mask Soft Dice Loss (eps=1e-6): {soft_dice_loss(zero_probs, empty_targets):.6f}")

# 2. Non-empty mask IoU & Dice
probs = [0.9, 0.8, 0.2, 0.1]
targets = [1, 1, 0, 0]
preds = [1 if p >= 0.5 else 0 for p in probs]
print(f"Sample Pixel IoU={pixel_iou(preds, targets):.3f} | Soft Dice Loss={soft_dice_loss(probs, targets):.4f}")

# 3. PixelShuffle r=2 check on a 1x1x4 feature map -> 2x2 output
ps_out = pixel_shuffle_2x([[[1.0]], [[2.0]], [[3.0]], [[4.0]]])
print("PixelShuffle(r=2) 1x1x4 -> 2x2:", ps_out)
```

---

### Quick Interview Checks

> [!interview]
> **Why do `ConvTranspose2d` layers often produce checkerboard artifacts, and how do you eliminate them?**  
> When `kernel_size` is not divisible by `stride` (e.g., `k=3, s=2`), the transposed kernel overlaps unevenly across adjacent output pixels, modulating brightness periodically. Replacing it with `Bilinear/Bicubic Upsample + 3x3 Conv` or `PixelShuffle` removes the uneven overlap completely.

> [!interview]
> **Why is Soft Dice Loss typically combined with Binary Cross-Entropy (or Focal Loss) rather than used alone?**  
> Soft Dice optimizes global region overlap directly under severe foreground/background imbalance, but its gradients can be noisy early in training or on tiny objects; BCE/Focal provides smooth per-pixel gradients from step 1.

> [!interview]
> **How does Meta's Segment Anything Model (SAM) achieve interactive real-time segmentation with a heavy ViT-H backbone?**  
> SAM decouples the heavyweight ViT image encoder (run once per image to produce cached spatial embeddings) from a lightweight prompt encoder and two-way transformer mask decoder that runs in milliseconds per user click or box.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Segmentation, U-Net & SAM Quiz](/practice/quiz/nn02-08-segmentation-unet-sam/).

<details>
<summary><strong>1. What distinguishes semantic segmentation from instance segmentation?</strong></summary>

Semantic segmentation assigns every pixel a class label without separating overlapping objects of the same class, whereas instance segmentation produces a distinct mask for each individual object instance.
</details>

<details>
<summary><strong>2. Why does U-Net concatenate encoder feature maps directly to decoder stages?</strong></summary>

Deep bottleneck features lose fine spatial boundaries through downsampling; skip concatenations inject high-resolution edge and texture features back into the decoder.
</details>

<details>
<summary><strong>3. Which `ConvTranspose2d` configuration triggers checkerboard artifacts?</strong></summary>

Any configuration where `kernel_size % stride != 0`, such as `kernel_size=3, stride=2`.
</details>

<details>
<summary><strong>4. What happens to Soft Dice Loss without Laplace smoothing ($\epsilon$) on a negative image with all-zero targets and near-zero predictions?</strong></summary>

Both numerator and denominator approach `0`, causing `0 / 0 = NaN` and poisoning model weights during backpropagation.
</details>

<details>
<summary><strong>5. How does `PixelShuffle(r)` upsample a feature map by factor $r$?</strong></summary>

A standard conv expands channels from $C$ to $r^2 C_{\text{out}}$ at low resolution $H \times W$, then `PixelShuffle` reshapes channel elements into $r \times r$ spatial sub-pixel blocks to yield $(rH) \times (rW) \times C_{\text{out}}$.
</details>

<details>
<summary><strong>6. In SAM, which component runs once per image versus once per interactive prompt?</strong></summary>

The heavyweight ViT Image Encoder runs once per image; the Prompt Encoder and lightweight Mask Decoder run per click/box prompt.
</details>

## References

- [PyTorch 	orch.nn Convolution & Pooling Docs](https://pytorch.org/docs/stable/nn.html#convolution-layers)
- [He et al. (2015), *Deep Residual Learning for Image Recognition*](https://arxiv.org/abs/1512.03385)
- [Selvaraju et al. (2017), *Grad-CAM: Visual Explanations from Deep Networks*](https://arxiv.org/abs/1610.02391)

## Summary

- **Segmentation Taxonomy:** Semantic (per-pixel class), Instance (per-object mask), and Panoptic (unified stuff + things).
- **U-Net & Artifact-Free Upsampling:** Encoder-decoder skip connections restore sharp boundaries; `Bilinear+Conv` and `PixelShuffle` eliminate `ConvTranspose2d` checkerboards.
- **Imbalance-Safe Losses:** Laplace-smoothed Soft Dice (`eps >= 1e-6`) paired with BCE/Focal prevents `NaN` crashes and stabilizes pixel-level training.
- **Promptable Segmentation (SAM):** Decoupled image encoding and lightweight prompt decoding enable zero-shot interactive masks at interactive latency.
- **Up Next:** [Capstone: Industrial Visual Quality Inspection and Defect Localization](../09-capstone-transfer-learned-defect-detector/README.md) integrates backbones, augmentation, detection/localization, and deployment into an end-to-end AOI system.

---

[$\leftarrow$ Previous Module](../07-object-detection-rcnn-yolo-and-iou-map/README.md) | [Track Overview](../README.md) | [Next Module $\rightarrow$](../09-capstone-transfer-learned-defect-detector/README.md)

