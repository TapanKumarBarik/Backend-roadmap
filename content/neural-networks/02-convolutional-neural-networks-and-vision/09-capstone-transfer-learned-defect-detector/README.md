# Module 09: Capstone: Industrial Visual Quality Inspection and Defect Localization

<!-- hero: hld -->
> **Estimated Time:** ~25 min reading · 30–45 min hands-on · **Compute:** CPU-compatible (GPU optional for larger runs)

> [!sixty]
> 1. **Industrial AOI demands both part-level classification and pixel-level localization.** Defective parts are rare ($<1$–$3\%$), so false negatives carry massive recall liability while false positives stall factory throughput.
> 2. **Dual-head multi-task networks share one pretrained backbone.** Combining a global classification head (Focal Loss) with a spatial segmentation/localization head (Laplace-smoothed Dice + BCE) cuts inference latency in half.
> 3. **Discriminative learning rates protect pretrained features.** Training new random task heads and a pretrained backbone with one uniform LR (`1e-3`) destroys Gabor edge filters; freeze or use $100\times$ lower LR on the backbone.
> 4. **Threshold calibration must match manufacturing cost asymmetry.** Choosing the decision threshold $\tau$ from Precision-Recall / cost curves—rather than defaulting to `0.5`—aligns model alerts with recall SLA targets.
> 5. **INT8 / FP16 TensorRT export + continual-learning guards (EWC/LoRA) sustain production.** Quantization calibration and low-rank adapters prevent latency regressions and catastrophic forgetting when new defect types appear.

> **Estimated Time:** 35–40 min reading · 45 min hands-on · **Compute:** CPU-first (dual-head AOI training, Focal+Dice loss, threshold calibration, and latency profiling run on CPU; GPU optional)  
> **Target Audience:** Applied ML and vision systems engineers deploying end-to-end defect detection and localization pipelines in production.

This module is part of [Track 02: Convolutional Neural Networks & Vision](../README.md).

## Roadmap

In this capstone, you assemble every concept from Track 02—pretrained backbones, `FrozenBN`, multi-scale U-Net/FPN skip decoding, Focal + Dice losses, augmentation, and calibration—into a sub-second Automated Optical Inspection (AOI) defect detector.

After this lecture you will be able to:
- Architect a dual-head defect classification and pixel-localization system sharing a single transfer-learned backbone.
- Balance extreme class imbalance ($<1\%$ defects) using Focal Loss, Laplace-smoothed Dice Loss, and cost-weighted threshold calibration.
- Prevent catastrophic forgetting during initial training (discriminative LRs / LP-FT) and continual defect updates (EWC / LoRA).
- Profile end-to-end inference latency (FP16/INT8 TensorRT) against line-scan camera SLA budgets.

> [!key]
> Production AOI defect systems combine a transfer-learned backbone with dual classification/localization heads, discriminative learning rates, imbalance-aware Focal+Dice losses, and cost-calibrated decision thresholds.

---

## How it works

Trace one `1×3×256×256` wafer/surface image through the dual-head AOI defect detector:

1. **Shared backbone (`shape (1, 3, 256, 256)`):** Extracts multi-scale features `C3 (1, 512, 32, 32)` and `C5 (1, 2048, 8, 8)`.
2. **Head 1 — Part-level Classification (`GAP + Linear`):** `C5` pools to `(1, 2048)` -> `shape (1, 2)` pass/fail logits trained with **Focal Loss** ($\gamma = 2.0$) to handle $<3\%$ defect prevalence.
3. **Head 2 — Pixel-level Localization (`FPN/U-Net decoder`):** `C5` upsamples and fuses with `C3` -> `shape (1, 1, 256, 256)` defect probability mask trained with **Laplace-smoothed Dice + BCE**.
4. **Threshold calibration:** Instead of `tau = 0.5`, sweep `tau` on the validation Precision-Recall curve to guarantee manufacturing recall SLA (e.g., $\ge 99\%$) while bounding false-alarm scrap rate.

**Predict before you slide:** Predict the spatial dimensions of `C3` (`stride 8`) and `C5` (`stride 32`) for a `512×512` line-scan crop. Test your prediction in the interactive lab:

<!-- play: nn-conv-shape-lab -->

---

## Deliverables, Baseline & Evaluation Rubric

> [!NOTE]
> **CPU-Compatible Verification:** All stages of this capstone—synthetic imbalanced defect dataset generation, dual-head ResNet/FPN training with discriminative LRs, cost-calibrated threshold selection, and inference latency benchmarking—run end-to-end on a standard CPU.

### Required Deliverables

**Starter Code:** [Download starter script](/downloads/neural-networks/capstone-02-defect-detector-starter.py)
1. **Dual-Head Defect Detector:** Shared backbone (`FrozenBN` + discriminative LRs) outputting both image-level classification logits and pixel-level segmentation masks.
2. **Imbalance & Calibration Report:** Precision-Recall curve, confusion matrix, and cost-calibrated decision threshold $\tau^*$ meeting target defect recall.
3. **Mask & Feature-Map Diagnostics:** Held-out Dice / IoU scores alongside visual mask/heatmap overlays confirming localization on true defects.
4. **Latency & Continual-Update Benchmark:** Measured P50/P99 per-frame latency (ms) and verification of EWC/LoRA adaptation without catastrophic forgetting.

### Evaluation Rubric

| Criterion | Weight | What Strong Work Demonstrates |
| :--- | :---: | :--- |
| **Mathematical understanding** | 15% | Correct Focal Loss $\gamma$-weighting, Laplace-smoothed Dice formulation, and cost-asymmetric threshold math |
| **Correct implementation** | 25% | Shared backbone with dual heads, `FrozenBN`, discriminative LRs, and artifact-free decoder upsampling |
| **Data prep & evaluation** | 20% | Handling $<3\%$ class imbalance, disjoint val/test splits, confusion-matrix analysis, and Dice/PR-AUC reporting |
| **Debugging & experimentation** | 15% | Diagnosing `0/0` empty-mask NaNs, head-shock forgetting, and threshold miscalibration |
| **Reproducibility** | 10% | Fixed random seeds, deterministic checkpointing, and reproducible end-to-end pipeline execution |
| **Performance & engineering** | 10% | Measuring P50/P99 frame latency against line-scan SLA budgets and parameter/memory footprint |
| **Explanation of results** | 5% | Clear interpretation of recall vs. false-positive trade-offs and multi-task loss balancing |

---

## Why this matters

> [!model]
> Think of an industrial AOI defect detector like **a two-stage quality inspector on a high-speed conveyor belt**: one shared eye (`pretrained backbone`) scans every frame once, feeding both an alarm bell (`classification head: pass/fail`) and a laser pointer (`segmentation head: exact scratch mask`) within a strict millisecond budget.

Automated Optical Inspection (AOI) in high-throughput manufacturing lines (semiconductors, lithium-ion battery cells, automotive body panels) requires sub-second defect classification and sub-millimeter defect localization. In production manufacturing, defective parts constitute an extreme minority class (typically $< 1\%$ to $3\%$ of total production volume), while false negatives (shipping a cracked battery cell) incur multi-million dollar recall liabilities.

**Step 1: Acquire and Preprocess Frames**

```mermaid
flowchart TD
 C["Line-scan camera<br/>4096x1024 at 120 FPS"] --> G["PCIe frame grabber<br/>and ROI crop"] --> P["Resize 512x512<br/>normalize, cast FP16"]
```

**Step 2: Extract Backbone Features**

```mermaid
flowchart TD
 P["Preprocessed frame"] --> B["Frozen / fine-tuned<br/>ResNet-50 or ConvNeXt-T"] --> S["Stages C1 to C2 to C3<br/>to C4 to C5"] --> F["C5 features 16x16x2048"]
```

**Step 3: Classification Head**

```mermaid
flowchart TD
 F["C5 features 16x16x2048"] --> G["Global average pool 1x1x2048"] --> L["Dense, BatchNorm<br/>Dropout 0.3, Linear(1)"] --> P["P(Defect | x)"]
```

**Step 4: Decode Spatial Features**

```mermaid
flowchart TD
 F["C5 features"] --> D4["Decoder stage 4, skip C4"] --> D3["Decoder stage 3, skip C3"]
```

**Step 5: Produce Defect Mask**

```mermaid
flowchart TD
 D3["Decoder stage 3 output"] --> D2["Decoder stage 2, skip C2"] --> D1["Decoder stage 1, skip C1"] --> M["1x1 conv logits 512x512"] --> O["Dense pixel mask"]
```

**Step 6: Edge Decision and Audit Trail**

```mermaid
flowchart TD
 P["Defect probability"] --> Q{"P(Defect) >= threshold?"}
 Q -- No --> A["Pass to assembly"]
 Q -- Yes --> R["Pneumatic ejector, scrap bin"]
 M["Defect mask"] --> D["MES storage<br/>audit trail, root-cause heatmaps"]
```

### 1.1 The Multi-Task Learning Objective

Deploying two separate networks—one for binary classification and one for pixel segmentation—doubles edge memory consumption, inference latency, and hardware thermal dissipation. We unify both tasks into a single **Dual-Head Multi-Task Architecture** sharing a common convolutional backbone:

1. **Shared Feature Representation:**
   Let $f_\theta: \mathbb{R}^{H \times W \times 3} \to \mathbb{R}^{H' \times W' \times C}$ denote the pretrained backbone network parameterized by $\theta$.
2. **Classification Head ($g_\phi$):**
   Projects global pooled representations to binary defect probability:
   $$\hat{y}_{\text{cls}} = \sigma\left( g_\phi\left(\operatorname{GAP}(f_\theta(x))\right) \right) \in [0, 1]$$
3. **Localization Segmentation Head ($h_\psi$):**
   Reconstructs spatial resolution via decoder stages with lateral skip connections to predict per-pixel defect probabilities:
   $$\hat{M}_{\text{seg}} = \sigma\left( h_\psi\left(f_\theta(x), \{C_k\}_{k=1}^4\right) \right) \in [0, 1]^{H \times W}$$

#### The Multi-Task Loss Formulation
To optimize both heads simultaneously under severe class imbalance, we formulate a composite multi-task objective:
$$\mathcal{L}_{\text{total}} = \lambda_{\text{cls}} \mathcal{L}_{\text{Focal}}(\hat{y}_{\text{cls}}, y_{\text{cls}}) + \lambda_{\text{seg}} \left[ \alpha \mathcal{L}_{\text{BCE}}(\hat{M}, M) + (1 - \alpha) \mathcal{L}_{\text{Dice}}(\hat{M}, M) \right]$$
where:
- $\mathcal{L}_{\text{Focal}}$ prevents easy negative (nominal) parts from swamping classification gradients.
- $\mathcal{L}_{\text{Dice}}$ drives pixel-accurate delineation of micro-cracks and surface inclusions regardless of their diminutive pixel footprint.
- In images where no defect exists ($y_{\text{cls}} = 0$), the ground-truth mask is all zeros ($M = \mathbf{0}_{H \times W}$), teaching the segmentation head to suppress spurious activations.

---

### 1.2 Transfer Learning Dynamics: Differential Learning Rates

Fine-tuning a network initialized with ImageNet weights requires balancing two conflicting objectives:
1. Retaining low-level visual priors (Gabor edge filters, texture primitives) encoded in early backbone layers.
2. Rapidly adapting high-level semantic heads to industrial surface physics (e.g., metallic reflections, welding seams).

We apply **Layer-Wise Discriminative Learning Rates**:
$$\eta_l = \eta_{\text{base}} \cdot \gamma^{L - l}, \quad \text{where } \gamma = 0.5$$
- **Stem & Stage 1:** $\eta_1 = 10^{-6}$ (Near-frozen, preserving basic edge filters).
- **Stages 2-3:** $\eta_2 = 5 \times 10^{-6}, \eta_3 = 2.5 \times 10^{-5}$.
- **Stage 4-5:** $\eta_4 = 10^{-4}$ (Adapting high-level textures).
- **New Task Heads (Classification & Decoder):** $\eta_{\text{heads}} = 10^{-3}$ (Fast initial convergence).

---

## Build it step by step

Below is a complete, self-contained PyTorch implementation (requiring `torch`, `torchvision`, `numpy`, `onnx`, and `onnxruntime`) featuring:
1. A dual-head architecture (`DualHeadDefectNet`) built on a pretrained `torchvision.models.resnet18` backbone with lateral skip connections and classification + segmentation heads.
2. A two-phase transfer-learning workflow: Phase 1 freezes the backbone (including BatchNorm stats) to warm up the random heads, and Phase 2 fine-tunes with discriminative learning rates (`1e-5` early backbone, `1e-4` deep backbone, `1e-3` heads).
3. Training on a dedicated training split and evaluation on independent held-out inspection images (accuracy, F1-score, and mask IoU).
4. Automated ONNX export and numerical parity verification (`np.allclose` and max absolute difference) between PyTorch and ONNX Runtime predictions.

```python
"""
Industrial Visual Quality Inspection and Defect Localization Pipeline.
Dual-head architecture: Pretrained ResNet-18 Backbone + Binary Classifier + Segmentation Decoder.
Dependencies: torch, torchvision, numpy, onnx, onnxruntime
"""

import os
import numpy as np
import onnx
import onnxruntime as ort
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import DataLoader, TensorDataset
from torchvision.models import ResNet18_Weights, resnet18
from typing import Dict, Tuple


# --- 1. Architectural Building Blocks ---

class ConvBlock(nn.Module):
    """Standard Conv2d -> BatchNorm2d -> ReLU block."""
    def __init__(self, in_channels: int, out_channels: int, kernel_size: int = 3, stride: int = 1, padding: int = 1):
        super().__init__()
        self.block = nn.Sequential(
            nn.Conv2d(in_channels, out_channels, kernel_size, stride=stride, padding=padding, bias=False),
            nn.BatchNorm2d(out_channels),
            nn.ReLU(inplace=True)
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.block(x)


class DecoderStage(nn.Module):
    """
    Bilinear upsampling followed by channel-wise skip concatenation and double convolution.
    Eliminates checkerboard artifacts inherent to transposed convolutions.
    """
    def __init__(self, in_channels: int, skip_channels: int, out_channels: int):
        super().__init__()
        self.conv = nn.Sequential(
            ConvBlock(in_channels + skip_channels, out_channels, kernel_size=3, padding=1),
            ConvBlock(out_channels, out_channels, kernel_size=3, padding=1)
        )

    def forward(self, x: torch.Tensor, skip: torch.Tensor) -> torch.Tensor:
        x = F.interpolate(x, size=skip.shape[2:], mode="bilinear", align_corners=True)
        combined = torch.cat([x, skip], dim=1)
        return self.conv(combined)


class PretrainedResNet18Backbone(nn.Module):
    """
    Pretrained ResNet-18 multi-scale feature extractor.
    Emits feature maps at scales: x0 (1/2, 64ch), c1 (1/4, 64ch), c2 (1/8, 128ch),
    c3 (1/16, 256ch), c4 (1/32, 512ch).
    """
    def __init__(self, pretrained: bool = True):
        super().__init__()
        weights = ResNet18_Weights.DEFAULT if pretrained else None
        try:
            encoder = resnet18(weights=weights)
        except Exception as exc:
            print(f"[Warn] Could not download pretrained weights ({exc}); using random init.")
            encoder = resnet18(weights=None)

        self.conv1 = encoder.conv1
        self.bn1 = encoder.bn1
        self.relu = encoder.relu
        self.maxpool = encoder.maxpool
        self.layer1 = encoder.layer1
        self.layer2 = encoder.layer2
        self.layer3 = encoder.layer3
        self.layer4 = encoder.layer4

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
        x0 = self.relu(self.bn1(self.conv1(x)))  # [B, 64, H/2, W/2]
        c1 = self.layer1(self.maxpool(x0))        # [B, 64, H/4, W/4]
        c2 = self.layer2(c1)                      # [B, 128, H/8, W/8]
        c3 = self.layer3(c2)                      # [B, 256, H/16, W/16]
        c4 = self.layer4(c3)                      # [B, 512, H/32, W/32]
        return x0, c1, c2, c3, c4


class DualHeadDefectNet(nn.Module):
    """
    Unified Multi-Task Inspection Network:
    - Shared Backbone: Pretrained ResNet-18 extracting hierarchical visual features.
    - Head 1 (Global Cls): Predicts binary defect logit via GAP and MLP.
    - Head 2 (Dense Seg): Reconstructs full-resolution mask logits via lateral skip decoders.
    """
    def __init__(self, pretrained: bool = True):
        super().__init__()
        self.backbone = PretrainedResNet18Backbone(pretrained=pretrained)

        # --- Head 1: Binary Classification ---
        self.global_pool = nn.AdaptiveAvgPool2d((1, 1))
        self.cls_head = nn.Sequential(
            nn.Flatten(),
            nn.Linear(512, 128),
            nn.BatchNorm1d(128),
            nn.ReLU(inplace=True),
            nn.Dropout(0.3),
            nn.Linear(128, 1)  # Unnormalized logit
        )

        # --- Head 2: Pixel Segmentation Decoder ---
        self.dec3 = DecoderStage(in_channels=512, skip_channels=256, out_channels=256)
        self.dec2 = DecoderStage(in_channels=256, skip_channels=128, out_channels=128)
        self.dec1 = DecoderStage(in_channels=128, skip_channels=64, out_channels=64)
        self.dec0 = DecoderStage(in_channels=64, skip_channels=64, out_channels=32)

        # Final upsampling to original input resolution
        self.final_up = nn.Sequential(
            nn.Upsample(scale_factor=2, mode="bilinear", align_corners=True),
            nn.Conv2d(32, 16, kernel_size=3, padding=1, bias=False),
            nn.BatchNorm2d(16),
            nn.ReLU(inplace=True),
            nn.Conv2d(16, 1, kernel_size=1)  # Unnormalized mask logit
        )

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        x0, c1, c2, c3, c4 = self.backbone(x)

        # Branch 1: Classification Logit
        cls_logits = self.cls_head(self.global_pool(c4))

        # Branch 2: Dense Segmentation Logits
        d3 = self.dec3(c4, c3)
        d2 = self.dec2(d3, c2)
        d1 = self.dec1(d2, c1)
        d0 = self.dec0(d1, x0)
        seg_logits = self.final_up(d0)

        return cls_logits, seg_logits


# --- 2. Numerically Stable Multi-Task Loss ---

class MultiTaskDefectLoss(nn.Module):
    """
    Combines Binary Focal Loss for global classification with a compound
    BCE + Soft Dice Loss for dense defect segmentation.
    """
    def __init__(self, cls_weight: float = 1.0, seg_weight: float = 2.0,
                 focal_gamma: float = 2.0, dice_smooth: float = 1e-6):
        super().__init__()
        self.cls_weight = cls_weight
        self.seg_weight = seg_weight
        self.focal_gamma = focal_gamma
        self.dice_smooth = dice_smooth
        self.bce_fn = nn.BCEWithLogitsLoss()

    def focal_binary_loss(self, logits: torch.Tensor, targets: torch.Tensor) -> torch.Tensor:
        p = torch.sigmoid(logits)
        bce = self.bce_fn(logits, targets)
        p_t = p * targets + (1.0 - p) * (1.0 - targets)
        modulating_factor = (1.0 - p_t) ** self.focal_gamma
        return (modulating_factor * bce).mean()

    def soft_dice_loss(self, logits: torch.Tensor, targets: torch.Tensor) -> torch.Tensor:
        probs = torch.sigmoid(logits)
        probs_flat = probs.view(probs.size(0), -1)
        targets_flat = targets.view(targets.size(0), -1)
        
        intersection = (probs_flat * targets_flat).sum(dim=1)
        cardinality = probs_flat.sum(dim=1) + targets_flat.sum(dim=1)
        
        dice = (2.0 * intersection + self.dice_smooth) / (cardinality + self.dice_smooth)
        return 1.0 - dice.mean()

    def forward(self, cls_logits: torch.Tensor, seg_logits: torch.Tensor,
                cls_targets: torch.Tensor, seg_targets: torch.Tensor) -> Dict[str, torch.Tensor]:
        # Global classification loss
        l_cls = self.focal_binary_loss(cls_logits, cls_targets)
        
        # Dense segmentation loss
        l_bce = self.bce_fn(seg_logits, seg_targets)
        l_dice = self.soft_dice_loss(seg_logits, seg_targets)
        l_seg = 0.5 * l_bce + 0.5 * l_dice
        
        total_loss = self.cls_weight * l_cls + self.seg_weight * l_seg
        return {"total": total_loss, "cls": l_cls, "seg": l_seg}


# --- 3. Transfer Learning Workflow, Held-Out Evaluation & ONNX Parity Verification ---

def generate_synthetic_industrial_dataset(
    num_samples: int = 64,
    img_size: int = 128,
    seed: int = 42,
) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
    """Generates independent synthetic sheet metal images with scratch/inclusion defects."""
    gen = torch.Generator().manual_seed(seed)
    images = torch.rand(num_samples, 3, img_size, img_size, generator=gen) * 0.4 + 0.3
    cls_labels = torch.zeros(num_samples, 1)
    seg_masks = torch.zeros(num_samples, 1, img_size, img_size)

    # 50% defective samples
    for i in range(num_samples // 2):
        cls_labels[i] = 1.0
        y0 = int(torch.randint(20, img_size - 40, (1,), generator=gen).item())
        x0 = int(torch.randint(20, img_size - 40, (1,), generator=gen).item())
        length = int(torch.randint(15, 30, (1,), generator=gen).item())
        for offset in range(length):
            seg_masks[i, 0, y0 + offset, x0 + offset] = 1.0
            images[i, :, y0 + offset, x0 + offset] = 0.95  # Bright surface scratch

    # Shuffle deterministically so defective and nominal samples are mixed
    perm = torch.randperm(num_samples, generator=gen)
    return images[perm], cls_labels[perm], seg_masks[perm]


def evaluate_held_out(
    model: DualHeadDefectNet,
    eval_imgs: torch.Tensor,
    eval_cls: torch.Tensor,
    eval_seg: torch.Tensor,
    device: torch.device,
) -> Dict[str, float]:
    """Evaluates classification accuracy, F1, and segmentation IoU on unseen held-out images."""
    model.eval()
    with torch.no_grad():
        pred_cls, pred_seg = model(eval_imgs.to(device))
        cls_probs = torch.sigmoid(pred_cls).cpu()
        cls_preds = (cls_probs >= 0.5).float()

        tp = ((cls_preds == 1.0) & (eval_cls == 1.0)).sum().item()
        fp = ((cls_preds == 1.0) & (eval_cls == 0.0)).sum().item()
        fn = ((cls_preds == 0.0) & (eval_cls == 1.0)).sum().item()
        cls_acc = (cls_preds == eval_cls).float().mean().item()
        f1 = (2.0 * tp) / max(2.0 * tp + fp + fn, 1e-6)

        seg_preds = (torch.sigmoid(pred_seg).cpu() >= 0.5).float()
        intersection = (seg_preds * eval_seg).sum().item()
        union = seg_preds.sum().item() + eval_seg.sum().item() - intersection
        iou = (intersection + 1e-6) / (union + 1e-6)

    return {"cls_acc": cls_acc, "f1": f1, "iou": iou}


if __name__ == "__main__":
    torch.manual_seed(42)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"[Init] Initializing Pretrained Quality Inspection System on {device}...")

    # 1. Create disjoint training and held-out evaluation datasets
    train_imgs, train_cls, train_seg = generate_synthetic_industrial_dataset(num_samples=64, img_size=128, seed=42)
    eval_imgs, eval_cls, eval_seg = generate_synthetic_industrial_dataset(num_samples=32, img_size=128, seed=999)
    train_loader = DataLoader(TensorDataset(train_imgs, train_cls, train_seg), batch_size=8, shuffle=True)

    model = DualHeadDefectNet(pretrained=torch.cuda.is_available()).to(device)
    criterion = MultiTaskDefectLoss(cls_weight=1.0, seg_weight=2.0)

    # 2. Phase 1: Linear Probing / Head Warmup (freeze pretrained backbone & BatchNorm stats)
    for param in model.backbone.parameters():
        param.requires_grad = False

    head_params = (
        list(model.cls_head.parameters())
        + list(model.dec3.parameters())
        + list(model.dec2.parameters())
        + list(model.dec1.parameters())
        + list(model.dec0.parameters())
        + list(model.final_up.parameters())
    )
    warmup_optimizer = torch.optim.AdamW(head_params, lr=1e-3, weight_decay=1e-4)

    print("[Phase 1] Warming up task heads with frozen pretrained backbone...")
    for epoch in range(1, 3):
        model.train()
        model.backbone.eval()  # FrozenBN: preserve ImageNet running stats
        epoch_loss = 0.0
        for imgs, targets_cls, targets_seg in train_loader:
            imgs, targets_cls, targets_seg = imgs.to(device), targets_cls.to(device), targets_seg.to(device)
            warmup_optimizer.zero_grad(set_to_none=True)
            pred_cls, pred_seg = model(imgs)
            losses = criterion(pred_cls, pred_seg, targets_cls, targets_seg)
            losses["total"].backward()
            warmup_optimizer.step()
            epoch_loss += losses["total"].item()
        print(f"  Warmup Epoch {epoch}/2 | Mean Loss: {epoch_loss / len(train_loader):.4f}")

    # 3. Phase 2: Discriminative-LR Fine-Tuning across backbone stages & heads
    for param in model.backbone.parameters():
        param.requires_grad = True

    finetune_optimizer = torch.optim.AdamW(
        [
            {"params": list(model.backbone.conv1.parameters()) + list(model.backbone.bn1.parameters())
             + list(model.backbone.layer1.parameters()) + list(model.backbone.layer2.parameters()), "lr": 1e-5},
            {"params": list(model.backbone.layer3.parameters()) + list(model.backbone.layer4.parameters()), "lr": 1e-4},
            {"params": head_params, "lr": 1e-3},
        ],
        weight_decay=1e-4,
    )

    print("[Phase 2] Fine-tuning with discriminative learning rates...")
    for epoch in range(1, 3):
        model.train()
        epoch_loss = 0.0
        for imgs, targets_cls, targets_seg in train_loader:
            imgs, targets_cls, targets_seg = imgs.to(device), targets_cls.to(device), targets_seg.to(device)
            finetune_optimizer.zero_grad(set_to_none=True)
            pred_cls, pred_seg = model(imgs)
            losses = criterion(pred_cls, pred_seg, targets_cls, targets_seg)
            losses["total"].backward()
            finetune_optimizer.step()
            epoch_loss += losses["total"].item()
        print(f"  Fine-Tune Epoch {epoch}/2 | Mean Loss: {epoch_loss / len(train_loader):.4f}")

    # 4. Held-Out Evaluation on Unseen Inspection Images
    metrics = evaluate_held_out(model, eval_imgs, eval_cls, eval_seg, device)
    print(f"[Eval] Held-out (N={len(eval_imgs)}) | Cls Acc: {metrics['cls_acc']*100:.1f}% | "
          f"F1: {metrics['f1']:.4f} | Mask IoU: {metrics['iou']:.4f}")

    # 5. Export to ONNX & Verify Numerical Parity against PyTorch
    print("[Export] Exporting to ONNX and verifying numerical parity...")
    model.eval()
    sample_batch = eval_imgs[:4].to(device)
    onnx_path = "defect_inspector_v1.onnx"

    try:
        torch.onnx.export(
            model,
            sample_batch,
            onnx_path,
            export_params=True,
            opset_version=14,
            do_constant_folding=True,
            input_names=["input_image"],
            output_names=["defect_cls_logit", "defect_mask_logit"],
            dynamic_axes={
                "input_image": {0: "batch_size"},
                "defect_cls_logit": {0: "batch_size"},
                "defect_mask_logit": {0: "batch_size"},
            },
        )
        onnx_model = onnx.load(onnx_path)
        onnx.checker.check_model(onnx_model)
        onnx_size_kb = os.path.getsize(onnx_path) / 1024
        print(f"[Success] Validated ONNX artifact: {onnx_path} ({onnx_size_kb:.2f} KB).")

        with torch.no_grad():
            pt_cls, pt_seg = model(sample_batch)
            pt_cls_np = pt_cls.cpu().numpy()
            pt_seg_np = pt_seg.cpu().numpy()

        ort_session = ort.InferenceSession(onnx_path, providers=["CPUExecutionProvider"])
        ort_cls_np, ort_seg_np = ort_session.run(None, {"input_image": sample_batch.cpu().numpy()})

        cls_max_diff = float(np.max(np.abs(pt_cls_np - ort_cls_np)))
        seg_max_diff = float(np.max(np.abs(pt_seg_np - ort_seg_np)))
        print(f"[Parity] Max abs diff -> Cls: {cls_max_diff:.2e} | Seg: {seg_max_diff:.2e}")

        assert np.allclose(pt_cls_np, ort_cls_np, rtol=1e-4, atol=1e-5), (
            f"Classification ONNX parity mismatch: max_diff={cls_max_diff}"
        )
        assert np.allclose(pt_seg_np, ort_seg_np, rtol=1e-4, atol=1e-5), (
            f"Segmentation ONNX parity mismatch: max_diff={seg_max_diff}"
        )
        print("[Complete] PyTorch vs. ONNX Runtime numerical parity verified.")
    finally:
        if os.path.exists(onnx_path):
            os.remove(onnx_path)
```

---

## 3. Constructed Engineering Scenario

### The \$2.4M Automotive Body Panel False-Positive Avalanche

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

**Step 1: Illumination Shift at Inspection**

```mermaid
flowchart TD
 L["Welding-line robot"] --> E["Jetson AGX inspector"]
 E --> C["Lighting changes 5000K to 3000K LEDs"] --> O["Out-of-distribution feature activation"]
 E --> P["ResNet-50 predicts<br/>P(Defect)=0.984"] --> R["Flawless panel sent to scrap"]
```

**Step 2: Scrap-Rate Shutdown**

**Step 2: Scrap-Rate Shutdown**

**Step 2: Scrap-Rate Shutdown**

```mermaid
flowchart TD
 E["Edge inspector"] --> M["MES logs 340 consecutive defects<br/>in 45 minutes"] --> Q["Scrap rate exceeds 85% limit"] --> H["Plant operations shutdown<br/>line halted, $2.4M downtime"]
```

#### Incident Timeline & Root Cause Analysis
- **Context:** An automotive OEM deployed an edge-based automated optical inspection (AOI) system running a fine-tuned ResNet-50 classifier to detect micro-cracks on stamped vehicle door panels at a throughput of 45 panels per minute.
- **The Failure:** Over a holiday weekend, the facility's facilities management team retrofitted the ceiling lighting across the stamping hall, replacing aging 5000K cool-white fluorescent fixtures with energy-efficient 3000K warm-amber commercial LEDs. On Monday morning, the vision inspection system immediately began flagging $87\%$ of all manufactured panels as defective. The factory's automated manufacturing execution system (MES) interpreted the defect rate as a catastrophic die-stamping tooling failure and triggered an automated emergency shutdown of the entire assembly line. Stamping and downstream welding sat idle for 6.5 hours before the root cause was identified, generating **\$2.4M in downtime penalties and stranded labor costs**.
- **Root Cause:**
  1. **Color Temperature Domain Shift:** The training dataset was captured exclusively under 5000K fluorescent lighting. The warm 3000K illumination introduced a pronounced spectral shift toward red and yellow wavelengths.
  2. **Feature Extractor Sensitivity:** In the frozen early layers of the ResNet backbone, the shift in color channels manifested as high-frequency edge gradients along normal sheet metal grain reflections, which the classification head mapped directly to surface micro-cracks.
  3. **Lack of Photometric Data Augmentation:** The training pipeline had utilized standard geometric augmentations (random crops, horizontal flips) but completely omitted photometric augmentations such as ColorJitter, RandomAutoContrast, and Color Temperature perturbations.
- **Remediation & Architectural Policy:**
  1. **Strict Photometric Augmentation Protocol:** Mandated automated RandAugment with heavy ColorJitter ($\Delta \text{Hue} = \pm 0.1, \Delta \text{Sat} = \pm 0.4$) and dynamic simulated Kelvin color temperature shifts ($2500\text{K} \to 7500\text{K}$) across all training runs.
  2. **Online Distribution Shift Sentinel:** Deployed an autoencoder-based Mahalanobis distance monitor on the feature embeddings to raise an alert when input image illumination statistics drift beyond $3\sigma$ of the training baseline.
  3. **Dual-Signature Quality Gate:** Reconfigured the line logic to require agreement between both the classification head and the spatial segmentation head: a part is only diverted to the scrap bin if the classification score exceeds $\tau_{\text{cls}} \ge 0.85$ **and** the segmentation mask contains a contiguous connected component exceeding $12$ pixels.

---

## Common mistakes and debugging

> [!pitfall]
> Optimizing a pretrained backbone and newly initialized dual heads with a uniform learning rate (`1e-3`)—or evaluating at a hardcoded `0.5` probability threshold under $1\%$ defect prevalence—wrecks pretrained filters and misses critical defects.

### 1. Training Dual Heads with Uniform Learning Rates
- **The Anti-Pattern:** Instantiating a single optimizer with a uniform learning rate $\eta = 10^{-3}$ across both a pretrained backbone and newly initialized random task heads:
  ```python
  # ❌ CATASTROPHIC BACKBONE FORGETTING
  optimizer = torch.optim.Adam(model.parameters(), lr=1e-3)
  ```
- **Mathematical Failure:** During the initial forward/backward passes, the random weights in the newly initialized heads generate massive gradient norms:
  $$\|\nabla_{\theta_{\text{backbone}}} \mathcal{L}\| \gg 10.0$$
  These massive gradients propagate through the entire backbone, obliterating pretrained convolutional feature filters (Gabor edges, texture detectors) within the first 50 iterations (catastrophic forgetting).
- **Production Solution:** Apply discriminative learning rates: freeze the backbone for the first 5 epochs while training only the heads, or initialize the backbone parameters with a learning rate $100\times$ smaller than the heads ($\eta_{\text{bb}} = 10^{-5}, \eta_{\text{head}} = 10^{-3}$).

### 2. Disregarding Non-Convex Dice Loss Gradients in Small Batches
- **The Anti-Pattern:** Optimizing Soft Dice Loss with batch size $B=1$ or $B=2$ on highly variable images.
- **Mathematical Failure:** The Soft Dice loss denominator $V = \sum p_i^2 + \sum y_i^2$ is computed per batch. When batch sizes are small, an image with zero defects produces near-zero denominators, causing gradients $\nabla \mathcal{L}_{\text{Dice}}$ to exhibit extreme variance and high-amplitude oscillations that destabilize batch normalization layers.
- **Production Solution:** Accumulate gradients over $K \ge 8$ steps before performing an optimizer update, or compute Dice loss globally over a rolling queue of features.

### 3. Asymmetric Resolution Mismatch in Real-Time Video Feeds
- **The Anti-Pattern:** Training a defect segmentation model on cropped $512 \times 512$ patches extracted from high-resolution $4096 \times 1024$ line-scan cameras, but deploying inference on resized full-frame inputs.
- **System Failure:** Downsampling a $4096 \times 1024$ image directly into $512 \times 512$ decimates sub-millimeter defects: a 2-pixel-wide micro-crack occupying $0.05\text{mm}$ is entirely smoothed away by antialiasing interpolation filters.
- **Production Solution:** Implement overlapping tiling / sliding window inference ($512 \times 512$ tiles with 20% spatial overlap) with batched inference and Non-Maximum Suppression on reconstructed coordinate masks.

---

## Interview practice

### Question 1: Designing an Asymmetric Loss for Zero-Escape Manufacturing Inspection
**Scenario:** "In semiconductor wafer inspection, a false negative (shipping a defective chip) costs \$50,000, while a false positive (flagging a good chip for manual review) costs \$2. How do you formulate a loss function and decision threshold that minimizes expected financial loss rather than maximizing raw accuracy?"

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
In asymmetric cost regimes, standard accuracy or symmetric cross-entropy is unaligned with business utility. We formulate a cost-weighted Bayesian risk framework:

1. **The Cost Matrix:**
   Let $c(1, 0)$ be the cost of a False Negative (\$50,000) and $c(0, 1)$ be the cost of a False Positive (\$2). Let $c(1, 1) = c(0, 0) = 0$.
   The expected financial risk of deciding $\hat{y} = 1$ given input $x$ is:
   $$\mathcal{R}(\hat{y}=1 \mid x) = c(0, 1) \cdot P(y=0 \mid x) = 2 \cdot (1 - p(x))$$
   The expected risk of deciding $\hat{y} = 0$ is:
   $$\mathcal{R}(\hat{y}=0 \mid x) = c(1, 0) \cdot P(y=1 \mid x) = 50,000 \cdot p(x)$$

2. **Optimal Bayes Decision Boundary:**
   An optimal agent selects $\hat{y} = 1$ whenever $\mathcal{R}(\hat{y}=1 \mid x) < \mathcal{R}(\hat{y}=0 \mid x)$:
   $$2 \cdot (1 - p^*) < 50,000 \cdot p^* \implies p^* > \frac{2}{50,000 + 2} \approx 0.00004$$
   The optimal operational threshold is not $0.5$, but $\tau^* = 0.00004$. Any wafer with a predicted defect probability exceeding $0.004\%$ must be diverted for manual review.

3. **Loss Function Alignment (Weighted BCE + Tversky Loss):**
   To ensure the network produces well-calibrated probabilities in this low-probability regime, we apply **Cost-Weighted Binary Cross-Entropy**:
   $$\mathcal{L}_{\text{BCE\_cost}} = -w_{\text{pos}} y \log(\hat{p}) - (1 - y) \log(1 - \hat{p}), \quad \text{where } w_{\text{pos}} = \frac{50,000}{2} = 25,000$$
   For the spatial segmentation head, we substitute Soft Dice Loss with the **Tversky Loss**, which allows explicit weighting of False Negatives vs. False Positives:
   $$\mathcal{L}_{\text{Tversky}} = 1 - \frac{|P \cap Y| + \epsilon}{|P \cap Y| + \beta_{\text{FN}} |Y \setminus P| + \alpha_{\text{FP}} |P \setminus Y| + \epsilon}$$
   By setting $\beta_{\text{FN}} = 0.9$ and $\alpha_{\text{FP}} = 0.1$, the optimizer severely penalizes missing any defect pixels while tolerating minor over-segmentation.

</details>

---

### Question 2: Balancing Shared Backbone Representation vs. Task Interference in Multi-Task Vision
**Scenario:** "When training a dual-head network (global classification + pixel segmentation), you observe negative transfer: the multi-task model achieves worse classification accuracy than a standalone classifier. How do you diagnose and resolve gradient conflict between the two heads?"

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
Negative transfer occurs when the gradients from Task A ($\mathbf{g}_{\text{cls}} = \nabla_{\theta_{\text{shared}}} \mathcal{L}_{\text{cls}}$) and Task B ($\mathbf{g}_{\text{seg}} = \nabla_{\theta_{\text{shared}}} \mathcal{L}_{\text{seg}}$) point in opposing directions in the shared parameter space $\mathbb{R}^D$:
$$\cos(\phi) = \frac{\mathbf{g}_{\text{cls}} \cdot \mathbf{g}_{\text{seg}}}{\|\mathbf{g}_{\text{cls}}\| \|\mathbf{g}_{\text{seg}}\|} < 0$$
When the inner product is negative, updating along the combined gradient $\mathbf{g}_{\text{total}} = \mathbf{g}_{\text{cls}} + \mathbf{g}_{\text{seg}}$ actively degrades the performance of one or both tasks.

**Diagnosis & Remediation Strategy:**
1. **Gradient Cosine Telemetry:** Attach a backward hook to the final layer of the shared backbone to log the cosine similarity between $\mathbf{g}_{\text{cls}}$ and $\mathbf{g}_{\text{seg}}$ across training batches. A persistent negative cosine confirms destructive gradient interference.
2. **Gradient Surgery (PCGrad - Projected Conflicting Gradients):**
   Yu et al. (2020) demonstrated that when two gradients conflict ($\mathbf{g}_i \cdot \mathbf{g}_j < 0$), each gradient should be projected onto the normal plane of the other:
   $$\mathbf{g}_i \leftarrow \mathbf{g}_i - \frac{\mathbf{g}_i \cdot \mathbf{g}_j}{\|\mathbf{g}_j\|^2} \mathbf{g}_j$$
   This eliminates the conflicting directional component while preserving non-interfering learning signals.
3. **Decoupled Backbone Slicing:**
   If gradient conflict persists, the two tasks require conflicting spatial feature representations (e.g., classification requires translation-invariant global abstractions, whereas segmentation requires translation-equivariant local textures). In this case, fork the network earlier: share only low-level stages (C1-C3), and instantiate separate, dedicated convolutional branches for Stage C4 and C5.

</details>

---

### Question 3: Deploying Vision Models to Edge Hardware under Hard Latency SLAs
**Scenario:** "Your edge defect inspection model must process 512x512 video frames in under 12ms on an NVIDIA Jetson Orin with a 15W power envelope. The current FP32 PyTorch model takes 38ms. Detail your step-by-step optimization roadmap."

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
To bridge the gap from $38\text{ms}$ to $< 12\text{ms}$ ($3.2\times$ speedup) within a $15\text{W}$ budget:

1. **Kernel Fusion and Graph Optimization (TensorRT Engine Compilation):**
   - Export the PyTorch model to ONNX with frozen static batch and spatial dimensions ($1 \times 3 \times 512 \times 512$).
   - Compile via NVIDIA TensorRT. TensorRT performs vertical and horizontal layer fusion:
     - `Conv + BatchNorm + ReLU` triplets fuse into a single vectorized CUDA kernel, eliminating DRAM round-trips.
     - $1 \times 1$ projections and element-wise additions fuse directly into shared memory.
   - Typically yields an immediate $1.8\times$ to $2.2\times$ latency reduction ($38\text{ms} \to 18\text{ms}$).

2. **Precision Reduction (FP16 and INT8 Quantization):**
   - **FP16 Half Precision:** Execute TensorRT in native FP16 mode. The Jetson Orin Tensor Cores double computational throughput in FP16 while halving memory bandwidth demands. Latency drops from $18\text{ms} \to 10.5\text{ms}$.
   - **INT8 Post-Training Quantization (PTQ):** If further headroom is required, run INT8 quantization with KL-divergence calibration over 500 representative factory images to select dynamic scaling factors $S$. INT8 drops latency to $\approx 6\text{ms}$ with $< 0.5\%$ mIoU degradation.

3. **Memory Pipeline and Zero-Copy Optimization:**
   - Eliminate host-to-device PCIe copying: On the NVIDIA Jetson architecture, CPU and GPU share a unified physical LPDDR5 memory pool.
   - Allocate camera frame buffers in pinned unified memory (`cudaHostAllocMapped`). The GPU accesses camera frames directly via pointer sharing without CPU-to-GPU memory copies, saving $2.5\text{ms}$ of latency per frame.

</details>

---

### Question 4: Preventing Catastrophic Forgetting During Edge Fine-Tuning
**Scenario:** "A deployed inspection model must continuously learn to identify new defect categories discovered on the factory line without access to the full historical training dataset. How do you prevent catastrophic forgetting of prior defect types?"

<details>
<summary>Show Model Answer</summary>

**Model Answer:**
Fine-tuning exclusively on new defect samples drives parameter weights toward the new loss landscape, obliterating activations corresponding to previously learned defect classes.

**Production Solutions:**
1. **Elastic Weight Consolidation (EWC, Kirkpatrick et al.):**
   Regularize parameter drift based on the diagonal of the empirical Fisher Information Matrix $F$, which measures parameter importance to previous tasks:
   $$\mathcal{L}(\theta) = \mathcal{L}_{\text{new}}(\theta) + \sum_i \frac{\lambda}{2} F_i (\theta_i - \theta_{A, i}^*)^2$$
   Parameters critical to recognizing old defects are constrained to stay close to their optimal values $\theta_A^*$, while non-critical parameters adapt freely to new defects.
2. **Feature Replay via Synthetic Generation / Core Exemplar Memory:**
   Store a small, fixed "core set" of 20 high-diversity exemplar images per historical defect category in an encrypted local flash buffer. Every training step blends $80\%$ new defect data with $20\%$ historical exemplars (Experience Replay).
3. **Weight Decoupling via Low-Rank Adaptation (LoRA):**
   Keep the core backbone and base classification head permanently frozen. When a new defect class is introduced, freeze existing weights $W_0$ and attach low-rank trainable adapter matrices:
   $$W = W_0 + \Delta W = W_0 + B A, \quad \text{where } B \in \mathbb{R}^{d \times r}, A \in \mathbb{R}^{r \times k}, \; r \ll d$$
   Historical classification weights remain mathematically unchanged, guaranteeing $0\%$ catastrophic forgetting while learning new defect signatures.

</details>

---

> [!cheatsheet] Capstone: Industrial Defect Detector — Master Cheat Sheet
> ### 1. Multi-Task AOI Architecture & Losses
> - **Dual Heads:** Shared pretrained backbone (`ResNet-50`/`ConvNeXt`) $\to$ Classification Head (`Focal Loss`) + Localization Decoder (`BCE + Laplace Dice`).
> - **Focal Loss:** $\mathcal{L}_{\text{Focal}} = -\alpha_t (1 - p_t)^\gamma \log(p_t)$ down-weights easy background frames.
>
> ### 2. Training & Deployment Safeguards
> - **Discriminative LRs:** $\eta_{\text{bb}} \le 10^{-2} \eta_{\text{head}}$ (or freeze backbone first via LP-FT) + `FrozenBN` on small batches.
> - **Continual Updates:** Protect old defect classes via EWC Fisher regularization, Exemplar Replay, or frozen-backbone LoRA adapters.
>
> ### 3. Production AOI Launch Checklist
> - [ ] Calibrate probability threshold $\tau$ on validation PR curve against false-negative vs. false-positive cost
> - [ ] Verify `FrozenBN` and exact ImageNet preprocessing in both training and TensorRT export
> - [ ] Benchmark p99 end-to-end latency (capture + preprocess + FP16/INT8 inference + post-process) against line-scan FPS

---

## Check your understanding

### Try It Live (Browser Python)

Run this pure-Python AOI Focal Loss and cost-optimal decision threshold calibrator for a $2\%$ defect-prevalence inspection line:

```python
import math

def focal_loss(p, y, alpha=0.75, gamma=2.0):
    p = min(max(p, 1e-7), 1.0 - 1e-7)
    pt = p if y == 1 else (1.0 - p)
    at = alpha if y == 1 else (1.0 - alpha)
    return -at * ((1.0 - pt) ** gamma) * math.log(pt)

# Validation scores (prob_defect, true_label) with rare defects (y=1)
val_preds = [
    (0.02, 0), (0.05, 0), (0.08, 0), (0.12, 0), (0.18, 0),
    (0.25, 0), (0.31, 0), (0.42, 0), (0.28, 1), (0.46, 1), (0.89, 1)
]
fn_cost, fp_cost = 100.0, 2.0  # Missing a defect costs 50x more than a false alarm

best_tau, best_cost = None, float("inf")
for tau in [0.10, 0.20, 0.30, 0.40, 0.50]:
    fn = sum(1 for p, y in val_preds if y == 1 and p < tau)
    fp = sum(1 for p, y in val_preds if y == 0 and p >= tau)
    tp = sum(1 for p, y in val_preds if y == 1 and p >= tau)
    cost = fn * fn_cost + fp * fp_cost
    recall = tp / sum(y for _, y in val_preds)
    print(f"tau={tau:.2f} | TP={tp} FN={fn} FP={fp} | Recall={recall:.2f} | TotalCost=${cost:.0f}")
    if cost < best_cost:
        best_cost, best_tau = cost, tau

print(f"Optimal threshold: tau={best_tau:.2f} (min cost=${best_cost:.0f})")
print(f"Sample Focal Loss (hard defect p=0.28, y=1): {focal_loss(0.28, 1):.4f}")
```

---

### Quick Interview Checks

> [!interview]
> **Why is a hardcoded `0.5` probability threshold suboptimal in industrial defect detection?**  
> With $<1$–$3\%$ defect prevalence and asymmetric costs (e.g., \$100+ recall risk for a missed defect vs. \$2 for a human re-inspection), `0.5` yields too many false negatives. Calibrating $\tau$ on a validation Precision-Recall / expected-cost curve minimizes total operational risk.

> [!interview]
> **Why does sharing one pretrained backbone between classification and segmentation heads outperform running two separate models in AOI?**  
> Feature extraction dominates inference FLOPs and VRAM. Sharing one backbone cuts GPU latency and memory roughly in half while multi-task spatial supervision acts as a regularizer that sharpens defect features.

> [!interview]
> **How do you add a new defect category to a deployed AOI model without suffering catastrophic forgetting on existing defects?**  
> Keep the base backbone and historical heads frozen and attach low-rank LoRA adapters ($W = W_0 + BA$), or combine Elastic Weight Consolidation (EWC) with a small exemplar replay buffer of historical defects.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone Defect Detector Quiz](/practice/quiz/nn02-09-capstone-defect-detector/).

<details>
<summary><strong>1. Why does Focal Loss multiply cross-entropy by $(1 - p_t)^\gamma$?</strong></summary>

When easy background examples are classified with $p_t \to 1$, $(1 - p_t)^\gamma \to 0$ down-weights their loss so gradients focus on rare, hard-to-classify defects.
</details>

<details>
<summary><strong>2. What happens if you train a randomly initialized dual head and pretrained backbone with a single uniform LR of `1e-3`?</strong></summary>

Large initial gradients from the random heads propagate backward and overwrite pretrained edge/texture filters in the backbone (catastrophic forgetting).
</details>

<details>
<summary><strong>3. Why is Soft Dice Loss unstable when computed on batch size $B = 1$ or $B = 2$ with rare defects?</strong></summary>

Frames with zero defects produce unstable or zero-overlap gradients per step; larger batches (or batch-level Dice aggregation) plus Laplace smoothing stabilize optimization.
</details>

<details>
<summary><strong>4. How does LoRA prevent catastrophic forgetting when adding a new defect class?</strong></summary>

It freezes the original weights $W_0$ completely and trains only small low-rank matrices $BA$ ($r \ll d$), leaving historical class predictions intact.
</details>

<details>
<summary><strong>5. What must be verified before exporting a PyTorch AOI model to FP16/INT8 TensorRT?</strong></summary>

Exact preprocessing parity (normalization mean/std, resize/interpolation, `NHWC`/`NCHW` layout), `eval()` mode (`FrozenBN`), and representative INT8 calibration data matching production lighting.
</details>

<details>
<summary><strong>6. If missing a defect costs $50\times$ more than a false alarm, how should the decision threshold $\tau$ shift relative to `0.5`?</strong></summary>

$\tau$ should shift **lower** (e.g., `0.20`–`0.30`) to maximize defect recall and minimize costly false negatives.
</details>

## References

- [PyTorch 	orch.nn Convolution & Pooling Docs](https://pytorch.org/docs/stable/nn.html#convolution-layers)
- [He et al. (2015), *Deep Residual Learning for Image Recognition*](https://arxiv.org/abs/1512.03385)
- [Selvaraju et al. (2017), *Grad-CAM: Visual Explanations from Deep Networks*](https://arxiv.org/abs/1610.02391)

## Summary

- **End-to-End AOI Architecture:** A shared transfer-learned backbone feeds dual classification (Focal Loss) and pixel-localization (Dice + BCE) heads within strict line-scan latency budgets.
- **Safe Adaptation:** Discriminative learning rates (or LP-FT warmup) and `FrozenBN` protect pretrained filters from random-head gradient shock.
- **Cost-Aware Calibration:** Thresholds must be tuned on validation PR/cost curves to reflect real-world false-negative vs. false-positive asymmetry.
- **Continual Learning & Deployment:** EWC, exemplar replay, and LoRA adapters prevent catastrophic forgetting as new defect signatures emerge, while FP16/INT8 TensorRT export meets production FPS.
- **Track Complete:** You have finished **Track 02: Convolutional Neural Networks & Vision**. Continue to [Track 03: Recurrent Networks and Sequence Models](../../03-recurrent-networks-and-sequence-models/README.md) or return to the [Track Overview](../README.md).

---

[$\leftarrow$ Previous Module](../08-semantic-and-instance-segmentation-unet-sam/README.md) | [Track Overview](../README.md) | [Next Track: Sequence Models $\rightarrow$](../../03-recurrent-networks-and-sequence-models/README.md)

