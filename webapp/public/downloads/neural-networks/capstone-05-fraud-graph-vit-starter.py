"""Capstone 05 Starter: Multi-Relational Fraud Graph & Document ViT Classifier.

Build a multimodal fraud classifier combining:
  1. Relational Graph Attention Network (RGAT) over heterogeneous ego-graphs.
  2. Document Vision Transformer (ViT) over KYC image patches.
  3. LayerNorm-aligned Gated Multimodal Fusion with missing-document fallback.
Enforces strict chronological train/val/test splits to prevent future leakage.

Dependencies:
    - numpy (required)
    - torch (required)

Compute:
    CPU-only for synthetic chronological verification; GPU optional for full runs.

Run:
    python capstone-05-fraud-graph-vit-starter.py
"""

from __future__ import annotations

from typing import Tuple

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

SEED = 42
HIDDEN_DIM = 64
NUM_RELATIONS = 3


def set_seed(seed: int = SEED) -> None:
    np.random.seed(seed)
    torch.manual_seed(seed)


def make_chronological_splits(
    n_samples: int = 120, seed: int = SEED
) -> Tuple[Tuple[torch.Tensor, ...], Tuple[torch.Tensor, ...], Tuple[torch.Tensor, ...]]:
    """Create strictly chronological train/val/test splits (no future leakage)."""
    rng = np.random.default_rng(seed)
    timestamps = np.arange(n_samples, dtype=np.int64)
    y = (rng.random(n_samples) < 0.15).astype(np.float32)
    # Small 64x64 KYC image stand-in (patch_size=16 -> 16 patches) for fast CPU smoke test.
    images = rng.normal(0.5, 0.2, size=(n_samples, 3, 64, 64)).astype(np.float32)
    node_feats = rng.normal(0.0, 1.0, size=(n_samples, 4, 16)).astype(np.float32)
    adj_rel = rng.integers(0, NUM_RELATIONS, size=(n_samples, 4, 4), dtype=np.int64)

    n_tr = int(0.70 * n_samples)
    n_va = int(0.15 * n_samples)

    def pack(s: slice) -> Tuple[torch.Tensor, ...]:
        return (
            torch.from_numpy(timestamps[s]),
            torch.from_numpy(images[s]),
            torch.from_numpy(node_feats[s]),
            torch.from_numpy(adj_rel[s]),
            torch.from_numpy(y[s]),
        )

    return pack(slice(0, n_tr)), pack(slice(n_tr, n_tr + n_va)), pack(slice(n_tr + n_va, None))


class DocumentViTEncoder(nn.Module):
    """Lightweight ViT encoder for KYC document forgery embeddings."""

    def __init__(self, img_size: int = 64, patch_size: int = 16, dim: int = HIDDEN_DIM) -> None:
        super().__init__()
        num_patches = (img_size // patch_size) ** 2
        self.patch_embed = nn.Conv2d(3, dim, kernel_size=patch_size, stride=patch_size)
        self.cls_token = nn.Parameter(torch.zeros(1, 1, dim))
        self.pos_embed = nn.Parameter(torch.zeros(1, num_patches + 1, dim))
        layer = nn.TransformerEncoderLayer(
            d_model=dim, nhead=4, dim_feedforward=dim * 2, batch_first=True, norm_first=True
        )
        self.encoder = nn.TransformerEncoder(layer, num_layers=2)
        self.norm = nn.LayerNorm(dim)

    def forward(self, images: torch.Tensor) -> torch.Tensor:
        x = self.patch_embed(images).flatten(2).transpose(1, 2)
        cls = self.cls_token.expand(x.size(0), -1, -1)
        x = torch.cat([cls, x], dim=1) + self.pos_embed
        return self.norm(self.encoder(x)[:, 0])


class SimpleRGATEncoder(nn.Module):
    """Relation-specific graph attention encoder over ego-graphs."""

    def __init__(self, in_dim: int = 16, dim: int = HIDDEN_DIM, num_relations: int = NUM_RELATIONS) -> None:
        super().__init__()
        self.rel_proj = nn.ModuleList([nn.Linear(in_dim, dim) for _ in range(num_relations)])
        self.rel_attn = nn.ParameterList(
            [nn.Parameter(torch.randn(dim * 2) * 0.05) for _ in range(num_relations)]
        )

    def forward(self, node_feats: torch.Tensor, adj_rel: torch.Tensor) -> torch.Tensor:
        # TODO: Replace with full multi-hop point-in-time RGAT aggregation.
        B, N, _ = node_feats.shape
        out = torch.zeros(B, N, HIDDEN_DIM, device=node_feats.device)
        for r, (proj, attn_vec) in enumerate(zip(self.rel_proj, self.rel_attn)):
            h_r = proj(node_feats)
            hi = h_r.unsqueeze(2).expand(-1, -1, N, -1)
            hj = h_r.unsqueeze(1).expand(-1, N, -1, -1)
            e = F.leaky_relu((torch.cat([hi, hj], dim=-1) * attn_vec).sum(dim=-1), 0.2)
            mask = (adj_rel == r).float()
            alpha = torch.softmax(e.masked_fill(mask == 0, -1e9), dim=-1) * mask
            out = out + torch.bmm(alpha, h_r)
        return F.elu(out[:, 0, :])


class FraudGraphViTFusion(nn.Module):
    """Gated cross-modal fusion with learned missing-document fallback."""

    def __init__(self, dim: int = HIDDEN_DIM) -> None:
        super().__init__()
        self.graph_enc = SimpleRGATEncoder(dim=dim)
        self.doc_enc = DocumentViTEncoder(dim=dim)
        self.missing_doc_token = nn.Parameter(torch.zeros(1, dim))
        self.norm_g = nn.LayerNorm(dim)
        self.norm_d = nn.LayerNorm(dim)
        self.gate = nn.Linear(dim * 2, dim)
        self.head = nn.Linear(dim, 1)

    def forward(
        self,
        node_feats: torch.Tensor,
        adj_rel: torch.Tensor,
        images: torch.Tensor | None = None,
    ) -> torch.Tensor:
        h_graph = self.norm_g(self.graph_enc(node_feats, adj_rel))
        if images is None:
            h_doc = self.norm_d(self.missing_doc_token.expand(node_feats.size(0), -1))
        else:
            h_doc = self.norm_d(self.doc_enc(images))
        g = torch.sigmoid(self.gate(torch.cat([h_graph, h_doc], dim=-1)))
        h_fused = g * h_graph + (1.0 - g) * h_doc
        return self.head(h_fused)


def main() -> None:
    set_seed(SEED)
    train_s, val_s, test_s = make_chronological_splits()
    tr_ts, tr_img, tr_nodes, tr_adj, tr_y = train_s
    va_ts, va_img, va_nodes, va_adj, va_y = val_s
    te_ts, _, _, _, _ = test_s

    # Verify strict chronological ordering (no future leakage).
    assert tr_ts.max().item() < va_ts.min().item() < te_ts.min().item(), "Chronological split leaked!"

    model = FraudGraphViTFusion()
    # TODO: Run staged baselines (Stage 1 Graph-only -> Stage 2 Image-only -> Stage 3 Multimodal)
    # and compute PR-AUC and Recall@FPR=0.1%.
    logits_full = model(tr_nodes[:8], tr_adj[:8], tr_img[:8])
    logits_no_doc = model(va_nodes[:8], va_adj[:8], images=None)

    assert logits_full.shape == (8, 1)
    assert logits_no_doc.shape == (8, 1)
    assert torch.isfinite(logits_full).all() and torch.isfinite(logits_no_doc).all()
    print(f"[PASS] Chronological split verified; full & missing-doc fusion shapes={logits_full.shape}")


if __name__ == "__main__":
    main()
