"""Capstone 01 Starter: Production-Grade Multimodal Classifier in PyTorch.

Architect a multimodal classifier fusing continuous numerical features (with
frozen training mean/std buffers), OOV-safe categorical entity embeddings, and
64-dim dense digit vectors through Pre-LayerNorm residual blocks. Export to
ONNX with dynamic_axes and benchmark P50/P99 latency.

Dependencies:
    - numpy (required)
    - torch (required)
    - onnx, onnxruntime (optional; used for ONNX export & numerical parity checks)

Compute:
    CPU-only; all training, export, and latency profiling run on CPU.

Run:
    python capstone-01-pytorch-classifier-starter.py
"""

from __future__ import annotations

import math
import time
from typing import Dict, List, Tuple

import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset

SEED = 42
NUM_FEATURES = 8
CAT_CARDINALITIES = [12, 50, 120]
DIGIT_DIM = 64
NUM_CLASSES = 10


def set_seed(seed: int = SEED) -> None:
    np.random.seed(seed)
    torch.manual_seed(seed)


def embedding_dim(cardinality: int) -> int:
    """Heuristic entity embedding size: min(50, max(4, ceil(sqrt(C))))."""
    return min(50, max(4, math.ceil(cardinality**0.5)))


def make_multimodal_splits(
    n_samples: int = 1200,
    seed: int = SEED,
) -> Tuple[Tuple[torch.Tensor, ...], Tuple[torch.Tensor, ...], Tuple[torch.Tensor, ...]]:
    """Generate leakage-free train / val / test splits for multimodal classification."""
    rng = np.random.default_rng(seed)
    y = rng.integers(0, NUM_CLASSES, size=n_samples, dtype=np.int64)
    x_num = rng.normal(loc=y[:, None] * 0.15, scale=1.0, size=(n_samples, NUM_FEATURES)).astype(np.float32)
    x_cat = np.column_stack(
        [rng.integers(0, c, size=n_samples, dtype=np.int64) for c in CAT_CARDINALITIES]
    )
    x_digit = rng.normal(loc=y[:, None] * 0.1, scale=0.5, size=(n_samples, DIGIT_DIM)).astype(np.float32)

    n_train = int(0.70 * n_samples)
    n_val = int(0.15 * n_samples)
    to_t = lambda arr: torch.from_numpy(arr)
    train = (to_t(x_num[:n_train]), to_t(x_cat[:n_train]), to_t(x_digit[:n_train]), to_t(y[:n_train]))
    val = (
        to_t(x_num[n_train : n_train + n_val]),
        to_t(x_cat[n_train : n_train + n_val]),
        to_t(x_digit[n_train : n_train + n_val]),
        to_t(y[n_train : n_train + n_val]),
    )
    test = (
        to_t(x_num[n_train + n_val :]),
        to_t(x_cat[n_train + n_val :]),
        to_t(x_digit[n_train + n_val :]),
        to_t(y[n_train + n_val :]),
    )
    return train, val, test


class PreLNResidualBlock(nn.Module):
    """Pre-LayerNorm residual feed-forward block preserving gradient identity."""

    def __init__(self, hidden_dim: int, dropout: float = 0.1) -> None:
        super().__init__()
        self.norm = nn.LayerNorm(hidden_dim)
        self.fc1 = nn.Linear(hidden_dim, hidden_dim)
        self.act = nn.GELU()
        self.drop = nn.Dropout(dropout)
        self.fc2 = nn.Linear(hidden_dim, hidden_dim)

    def forward(self, h: torch.Tensor) -> torch.Tensor:
        # TODO: Return h + self.fc2(self.drop(self.act(self.fc1(self.norm(h)))))
        return h + self.fc2(self.drop(self.act(self.fc1(self.norm(h)))))


class MultimodalClassifier(nn.Module):
    """Multimodal classifier with frozen standardization buffers and OOV-safe embeddings."""

    def __init__(
        self,
        num_features: int,
        cat_cardinalities: List[int],
        digit_dim: int,
        num_classes: int,
        hidden_dim: int = 96,
        num_mean: torch.Tensor | None = None,
        num_std: torch.Tensor | None = None,
    ) -> None:
        super().__init__()
        mean = num_mean if num_mean is not None else torch.zeros(num_features)
        std = num_std if num_std is not None else torch.ones(num_features)
        self.register_buffer("num_mean", mean.clone().detach())
        self.register_buffer("num_std", torch.clamp(std.clone().detach(), min=1e-6))
        self.cat_cardinalities = cat_cardinalities

        # Reserve index C_k for Out-of-Vocabulary (OOV) tokens.
        self.embeddings = nn.ModuleList(
            [nn.Embedding(c + 1, embedding_dim(c)) for c in cat_cardinalities]
        )
        total_emb_dim = sum(embedding_dim(c) for c in cat_cardinalities)
        self.digit_proj = nn.Sequential(nn.Linear(digit_dim, 32), nn.GELU())
        fused_dim = num_features + total_emb_dim + 32

        self.input_proj = nn.Sequential(nn.Linear(fused_dim, hidden_dim), nn.LayerNorm(hidden_dim))
        self.blocks = nn.Sequential(PreLNResidualBlock(hidden_dim), PreLNResidualBlock(hidden_dim))
        self.head = nn.Sequential(nn.LayerNorm(hidden_dim), nn.Linear(hidden_dim, num_classes))

    def forward(
        self, x_num: torch.Tensor, x_cat: torch.Tensor, x_digit: torch.Tensor
    ) -> torch.Tensor:
        x_norm = (x_num - self.num_mean) / (self.num_std + 1e-6)
        embs = []
        for idx, (emb, card) in enumerate(zip(self.embeddings, self.cat_cardinalities)):
            # Clamp out-of-range IDs to the reserved OOV slot `card`.
            safe_ids = torch.where(
                (x_cat[:, idx] >= 0) & (x_cat[:, idx] < card),
                x_cat[:, idx],
                torch.full_like(x_cat[:, idx], card),
            )
            embs.append(emb(safe_ids))
        h_digit = self.digit_proj(x_digit)
        h = self.input_proj(torch.cat([x_norm, *embs, h_digit], dim=-1))
        h = self.blocks(h)
        return self.head(h)


def benchmark_latency_ms(
    model: nn.Module, sample_inputs: Tuple[torch.Tensor, ...], runs: int = 50
) -> Dict[str, float]:
    """Measure P50/P95/P99 eager CPU inference latency in milliseconds."""
    model.eval()
    times: List[float] = []
    with torch.inference_mode():
        for _ in range(5):
            _ = model(*sample_inputs)
        for _ in range(runs):
            t0 = time.perf_counter()
            _ = model(*sample_inputs)
            times.append((time.perf_counter() - t0) * 1000.0)
    arr = np.array(times)
    return {
        "p50_ms": float(np.percentile(arr, 50)),
        "p95_ms": float(np.percentile(arr, 95)),
        "p99_ms": float(np.percentile(arr, 99)),
    }


def main() -> None:
    set_seed(SEED)
    train_data, val_data, test_data = make_multimodal_splits()
    x_num_tr, x_cat_tr, x_dig_tr, y_tr = train_data

    # Compute standardization statistics strictly on the training split.
    num_mean = x_num_tr.mean(dim=0)
    num_std = x_num_tr.std(dim=0, unbiased=False)

    model = MultimodalClassifier(
        num_features=NUM_FEATURES,
        cat_cardinalities=CAT_CARDINALITIES,
        digit_dim=DIGIT_DIM,
        num_classes=NUM_CLASSES,
        num_mean=num_mean,
        num_std=num_std,
    )

    # TODO: Implement full AdamW + Warmup/Cosine training loop with gradient clipping.
    loader = DataLoader(TensorDataset(*train_data), batch_size=64, shuffle=True)
    opt = torch.optim.AdamW(model.parameters(), lr=3e-3, weight_decay=1e-2)
    loss_fn = nn.CrossEntropyLoss()
    model.train()
    for xb_num, xb_cat, xb_dig, yb in loader:
        opt.zero_grad()
        loss = loss_fn(model(xb_num, xb_cat, xb_dig), yb)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step()

    # Edge-case verification: N = 1 and OOV category IDs
    model.eval()
    with torch.inference_mode():
        oov_cat = torch.tensor([[999, -1, 500]], dtype=torch.long)
        out_single = model(test_data[0][:1], oov_cat, test_data[2][:1])
    assert out_single.shape == (1, NUM_CLASSES)
    assert torch.isfinite(out_single).all(), "N=1 / OOV inference produced non-finite values."

    # TODO: Export to TorchScript (`torch.jit.trace`) and ONNX with `dynamic_axes`
    # and assert max_abs_diff < 1e-5 at batch_size=1 and batch_size=32.
    stats = benchmark_latency_ms(model, (test_data[0][:1], test_data[1][:1], test_data[2][:1]))
    print(f"[PASS] Multimodal N=1 & OOV checks ok; eager P50={stats['p50_ms']:.2f}ms P99={stats['p99_ms']:.2f}ms")


if __name__ == "__main__":
    main()
