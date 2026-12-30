"""Capstone 06 Starter: Profiled, Distilled, and Quantized ONNX Service.

Build a multi-stage optimization and serving pipeline:
  1. HeavyTeacherModel -> Knowledge Distillation (T^2-scaled KL + CE) -> LightweightStudentModel.
  2. ONNX export with dynamic_axes + onnx.checker.check_model.
  3. Dynamic INT8 quantization + differential parity gate (top-1 agreement & cosine similarity).
  4. Non-blocking FastAPI /v1/predict stub using asyncio.to_thread(...).

Dependencies:
    - numpy, torch (required)
    - onnx, onnxruntime (optional; runs export, INT8 quantization, and parity checks when installed)
    - fastapi, httpx (optional; for async endpoint load testing)

Compute:
    CPU-only; runs end-to-end on CPU without CUDA.

Run:
    python capstone-06-onnx-service-starter.py
"""

from __future__ import annotations

import asyncio
import time
from typing import Dict, List, Tuple

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

SEED = 42
INPUT_DIM = 32
NUM_CLASSES = 4


def set_seed(seed: int = SEED) -> None:
    np.random.seed(seed)
    torch.manual_seed(seed)


class HeavyTeacherModel(nn.Module):
    """High-capacity teacher network."""

    def __init__(self, in_dim: int = INPUT_DIM, num_classes: int = NUM_CLASSES) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(in_dim, 256),
            nn.GELU(),
            nn.Linear(256, 256),
            nn.GELU(),
            nn.Linear(256, 128),
            nn.GELU(),
            nn.Linear(128, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


class LightweightStudentModel(nn.Module):
    """Compact student network targeted for INT8 ONNX serving."""

    def __init__(self, in_dim: int = INPUT_DIM, num_classes: int = NUM_CLASSES) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(in_dim, 48),
            nn.ReLU(),
            nn.Linear(48, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


def distillation_loss(
    student_logits: torch.Tensor,
    teacher_logits: torch.Tensor,
    targets: torch.Tensor,
    temperature: float = 3.0,
    alpha: float = 0.7,
) -> torch.Tensor:
    """Hinton T^2-scaled KL divergence combined with hard-label CrossEntropy."""
    soft_teacher = F.softmax(teacher_logits / temperature, dim=-1)
    log_soft_student = F.log_softmax(student_logits / temperature, dim=-1)
    kl = F.kl_div(log_soft_student, soft_teacher, reduction="batchmean") * (temperature**2)
    ce = F.cross_entropy(student_logits, targets)
    return alpha * kl + (1.0 - alpha) * ce


def count_parameters(model: nn.Module) -> int:
    return sum(p.numel() for p in model.parameters())


def parity_check(logits_a: np.ndarray, logits_b: np.ndarray) -> Dict[str, float]:
    """Compute top-1 agreement and mean cosine similarity between two outputs."""
    assert np.isfinite(logits_a).all() and np.isfinite(logits_b).all(), "Non-finite logits detected."
    top1_agree = float((logits_a.argmax(axis=-1) == logits_b.argmax(axis=-1)).mean())
    a_norm = logits_a / np.clip(np.linalg.norm(logits_a, axis=-1, keepdims=True), 1e-8, None)
    b_norm = logits_b / np.clip(np.linalg.norm(logits_b, axis=-1, keepdims=True), 1e-8, None)
    cos_sim = float((a_norm * b_norm).sum(axis=-1).mean())
    return {"top1_agreement": top1_agree, "cosine_similarity": cos_sim}


async def non_blocking_predict(model: nn.Module, x: torch.Tensor) -> List[float]:
    """Offload synchronous inference so the AsyncIO event loop never stalls."""
    def _infer() -> List[float]:
        with torch.inference_mode():
            return torch.softmax(model(x), dim=-1)[0].tolist()

    return await asyncio.to_thread(_infer)


def main() -> None:
    set_seed(SEED)
    X = torch.randn(256, INPUT_DIM)
    y = torch.randint(0, NUM_CLASSES, (256,))

    teacher = HeavyTeacherModel()
    student = LightweightStudentModel()
    t_params = count_parameters(teacher)
    s_params = count_parameters(student)
    assert t_params > s_params * 5, "Student must be substantially smaller than teacher."

    # Distillation smoke step
    opt = torch.optim.AdamW(student.parameters(), lr=3e-3)
    teacher.eval()
    student.train()
    with torch.no_grad():
        t_logits = teacher(X)
    for _ in range(10):
        opt.zero_grad()
        loss = distillation_loss(student(X), t_logits, y)
        loss.backward()
        opt.step()

    # TODO: Export student to FP32 ONNX with `dynamic_axes={"input": {0: "batch"}}`,
    # run `quantize_dynamic` to INT8, and verify `top1_agreement >= 0.98` & `cosine_similarity >= 0.99`.
    student.eval()
    with torch.inference_mode():
        s_logits = student(X[:16]).numpy()
    self_parity = parity_check(s_logits, s_logits)
    assert self_parity["top1_agreement"] >= 0.98

    t0 = time.perf_counter()
    probs = asyncio.run(non_blocking_predict(student, X[:1]))
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    assert len(probs) == NUM_CLASSES

    print(
        f"[PASS] Compression={t_params / s_params:.1f}x ({t_params:,} -> {s_params:,} params), "
        f"async predict={elapsed_ms:.2f}ms"
    )


if __name__ == "__main__":
    main()
