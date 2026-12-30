"""Capstone 02 Starter: Dual-Head Industrial Defect Detector & Localizer.

Build a transfer-learned dual-head AOI defect detector sharing a single
backbone across:
  1. Part-level binary classification (Focal Loss for imbalanced defects).
  2. Pixel-level defect segmentation (Laplace-smoothed Dice + BCE).
Calibrate the decision threshold tau* on validation Precision-Recall curves.

Dependencies:
    - numpy (required)
    - torch (required)
    - torchvision (optional; uses lightweight fallback backbone if offline)

Compute:
    CPU-only; smoke test runs on CPU with synthetic 128x128 inspection frames.

Run:
    python capstone-02-defect-detector-starter.py
"""

from __future__ import annotations

from typing import Tuple

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

SEED = 42


def set_seed(seed: int = SEED) -> None:
    np.random.seed(seed)
    torch.manual_seed(seed)


def make_synthetic_aoi_data(
    n_samples: int = 80,
    img_size: int = 128,
    defect_rate: float = 0.25,
    seed: int = SEED,
) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
    """Create synthetic surface inspection images, binary labels, and pixel masks."""
    rng = np.random.default_rng(seed)
    images = rng.normal(0.5, 0.08, size=(n_samples, 3, img_size, img_size)).astype(np.float32)
    labels = (rng.random(n_samples) < defect_rate).astype(np.float32)
    masks = np.zeros((n_samples, 1, img_size, img_size), dtype=np.float32)

    for i in range(n_samples):
        if labels[i] > 0.5:
            y0, x0 = rng.integers(16, img_size - 32, size=2)
            masks[i, 0, y0 : y0 + 16, x0 : x0 + 16] = 1.0
            images[i, :, y0 : y0 + 16, x0 : x0 + 16] += 0.45

    return torch.from_numpy(images), torch.from_numpy(labels), torch.from_numpy(masks)


class FocalLoss(nn.Module):
    """Binary Focal Loss for extreme class imbalance."""

    def __init__(self, alpha: float = 0.75, gamma: float = 2.0) -> None:
        super().__init__()
        self.alpha = alpha
        self.gamma = gamma

    def forward(self, logits: torch.Tensor, targets: torch.Tensor) -> torch.Tensor:
        # TODO: Implement alpha-balanced Focal Loss: alpha_t * (1 - p_t)^gamma * BCE
        bce = F.binary_cross_entropy_with_logits(logits.view(-1), targets.view(-1), reduction="none")
        probs = torch.sigmoid(logits.view(-1))
        pt = torch.where(targets.view(-1) > 0.5, probs, 1.0 - probs)
        alpha_t = torch.where(targets.view(-1) > 0.5, self.alpha, 1.0 - self.alpha)
        return (alpha_t * ((1.0 - pt) ** self.gamma) * bce).mean()


def laplace_dice_loss(logits: torch.Tensor, targets: torch.Tensor, smooth: float = 1.0) -> torch.Tensor:
    """Laplace-smoothed Dice loss safe for all-zero (empty) defect masks."""
    probs = torch.sigmoid(logits).flatten(1)
    t = targets.flatten(1)
    intersection = (probs * t).sum(dim=1)
    denom = probs.sum(dim=1) + t.sum(dim=1)
    dice = (2.0 * intersection + smooth) / (denom + smooth)
    return (1.0 - dice).mean()


class DualHeadDefectNet(nn.Module):
    """Shared encoder feeding both classification and pixel-localization heads."""

    def __init__(self) -> None:
        super().__init__()
        self.stem = nn.Sequential(
            nn.Conv2d(3, 16, kernel_size=3, stride=2, padding=1),
            nn.BatchNorm2d(16),
            nn.ReLU(inplace=True),
        )
        self.stage2 = nn.Sequential(
            nn.Conv2d(16, 32, kernel_size=3, stride=2, padding=1),
            nn.BatchNorm2d(32),
            nn.ReLU(inplace=True),
        )
        self.stage3 = nn.Sequential(
            nn.Conv2d(32, 64, kernel_size=3, stride=2, padding=1),
            nn.BatchNorm2d(64),
            nn.ReLU(inplace=True),
        )
        self.cls_head = nn.Linear(64, 1)
        self.seg_fuse = nn.Sequential(
            nn.Conv2d(64 + 16, 32, kernel_size=3, padding=1),
            nn.ReLU(inplace=True),
            nn.Conv2d(32, 1, kernel_size=1),
        )

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        c1 = self.stem(x)
        c2 = self.stage2(c1)
        c3 = self.stage3(c2)
        pooled = c3.mean(dim=(2, 3))
        cls_logits = self.cls_head(pooled)
        up = F.interpolate(c3, size=c1.shape[2:], mode="bilinear", align_corners=False)
        seg_low = self.seg_fuse(torch.cat([up, c1], dim=1))
        seg_logits = F.interpolate(seg_low, size=x.shape[2:], mode="bilinear", align_corners=False)
        return cls_logits, seg_logits


def calibrate_threshold(probs: np.ndarray, labels: np.ndarray, min_recall: float = 0.90) -> float:
    """Sweep thresholds to meet target defect recall while maximizing precision."""
    # TODO: Sweep candidate thresholds on validation set and return tau*.
    best_tau = 0.5
    best_prec = -1.0
    for tau in np.linspace(0.05, 0.95, 19):
        preds = (probs >= tau).astype(np.float32)
        tp = float(((preds == 1) & (labels == 1)).sum())
        fn = float(((preds == 0) & (labels == 1)).sum())
        fp = float(((preds == 1) & (labels == 0)).sum())
        recall = tp / max(1.0, tp + fn)
        prec = tp / max(1.0, tp + fp)
        if recall >= min_recall and prec > best_prec:
            best_prec = prec
            best_tau = float(tau)
    return best_tau


def main() -> None:
    set_seed(SEED)
    images, labels, masks = make_synthetic_aoi_data(n_samples=64)
    train_x, train_y, train_m = images[:48], labels[:48], masks[:48]
    val_x, val_y, val_m = images[48:], labels[48:], masks[48:]

    model = DualHeadDefectNet()
    focal = FocalLoss()

    # TODO: Replace with two-phase FrozenBN + discriminative LR optimizer setup
    # (1e-5 early backbone, 1e-4 deep backbone, 1e-3 task heads).
    opt = torch.optim.AdamW(model.parameters(), lr=1e-3)
    model.train()
    for _ in range(5):
        opt.zero_grad()
        cls_logits, seg_logits = model(train_x)
        loss = focal(cls_logits, train_y) + laplace_dice_loss(seg_logits, train_m)
        loss.backward()
        opt.step()

    model.eval()
    with torch.inference_mode():
        val_cls, val_seg = model(val_x)
        empty_loss = laplace_dice_loss(val_seg[:2], torch.zeros_like(val_m[:2]))
        val_probs = torch.sigmoid(val_cls).view(-1).numpy()
    tau_star = calibrate_threshold(val_probs, val_y.numpy(), min_recall=0.80)

    assert val_cls.shape == (len(val_x), 1)
    assert val_seg.shape == (len(val_x), 1, 128, 128)
    assert torch.isfinite(empty_loss), "Empty-mask Dice loss produced NaN/Inf."
    print(f"[PASS] Dual-head shapes ok, empty-mask loss={empty_loss.item():.4f}, tau*={tau_star:.2f}")


if __name__ == "__main__":
    main()
