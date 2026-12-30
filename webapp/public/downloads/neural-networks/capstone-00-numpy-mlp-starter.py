"""Capstone 00 Starter: Neural Network Classifier from Scratch in NumPy.

Build a modular 64-32-10 MLP from scratch in NumPy (Dense, ReLU, LayerNorm,
SoftmaxCrossEntropy, SGD with momentum, and AdamW) and verify it with the
three pre-training checks: initial loss ~ ln(10), central finite-difference
gradient check (< 1e-6), and single-batch memorization.

Dependencies:
    - numpy (required)
    - scikit-learn (optional; falls back to synthetic 64-dim digits if absent)

Compute:
    CPU-only; runs end-to-end in a few seconds on any standard CPU.

Run:
    python capstone-00-numpy-mlp-starter.py
"""

from __future__ import annotations

import math
from typing import Dict, List, Tuple

import numpy as np

SEED = 42
NUM_CLASSES = 10
INPUT_DIM = 64
HIDDEN_DIM = 32


def load_digits_split(
    seed: int = SEED,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Load 8x8 digits scaled to [0, 1] with a deterministic 1,347 / 450 split."""
    rng = np.random.default_rng(seed)
    try:
        from sklearn.datasets import load_digits

        digits = load_digits()
        X = (digits.data / 16.0).astype(np.float64)
        y = digits.target.astype(np.int64)
    except ImportError:
        # Synthetic fallback matching UCI digits shape (1797, 64) and 10 classes.
        n_total = 1797
        centers = rng.normal(0.0, 1.0, size=(NUM_CLASSES, INPUT_DIM))
        y = rng.integers(0, NUM_CLASSES, size=n_total, dtype=np.int64)
        X = np.clip(centers[y] * 0.25 + 0.5 + rng.normal(0.0, 0.15, size=(n_total, INPUT_DIM)), 0.0, 1.0)

    perm = rng.permutation(len(X))
    X, y = X[perm], y[perm]
    split = 1347
    return X[:split], y[:split], X[split:], y[split:]


class Dense:
    """Fully connected layer with in-place gradient buffers."""

    def __init__(
        self,
        in_features: int,
        out_features: int,
        rng: np.random.Generator,
        scale: float | None = None,
    ) -> None:
        std = scale if scale is not None else math.sqrt(2.0 / in_features)
        self.W = rng.normal(0.0, std, size=(in_features, out_features)).astype(np.float64)
        self.b = np.zeros(out_features, dtype=np.float64)
        self.dW = np.zeros_like(self.W)
        self.db = np.zeros_like(self.b)
        self._x: np.ndarray | None = None

    def params_and_grads(self) -> List[Tuple[np.ndarray, np.ndarray]]:
        return [(self.W, self.dW), (self.b, self.db)]

    def forward(self, X: np.ndarray) -> np.ndarray:
        self._x = X
        # TODO: Return X @ self.W + self.b
        return X @ self.W + self.b

    def backward(self, dZ: np.ndarray) -> np.ndarray:
        assert self._x is not None, "Call forward() before backward()."
        # TODO: Update self.dW[:] and self.db[:] in place, and return dX = dZ @ self.W.T
        self.dW[:] = self._x.T @ dZ
        self.db[:] = dZ.sum(axis=0)
        return dZ @ self.W.T


class ReLU:
    """Elementwise ReLU activation."""

    def __init__(self) -> None:
        self._mask: np.ndarray | None = None

    def forward(self, X: np.ndarray) -> np.ndarray:
        # TODO: Cache mask (X > 0) and return np.maximum(0.0, X)
        self._mask = X > 0.0
        return np.maximum(0.0, X)

    def backward(self, dZ: np.ndarray) -> np.ndarray:
        assert self._mask is not None, "Call forward() before backward()."
        # TODO: Propagate gradient only where input was > 0
        return dZ * self._mask


class SoftmaxCrossEntropy:
    """Numerically stable softmax cross-entropy loss with batch-mean scaling."""

    def __init__(self) -> None:
        self._probs: np.ndarray | None = None
        self._y: np.ndarray | None = None

    def forward(self, logits: np.ndarray, y: np.ndarray) -> float:
        # TODO: Subtract row-wise max(logits) for stability, compute softmax probs,
        # cache probs and y, and return mean(-log(p_correct)).
        shifted = logits - logits.max(axis=1, keepdims=True)
        exp_z = np.exp(shifted)
        probs = exp_z / exp_z.sum(axis=1, keepdims=True)
        self._probs = probs
        self._y = y
        B = logits.shape[0]
        return float(-np.log(np.clip(probs[np.arange(B), y], 1e-12, 1.0)).mean())

    def backward(self) -> np.ndarray:
        assert self._probs is not None and self._y is not None
        # TODO: Return (P - one_hot(y)) / B
        B = self._probs.shape[0]
        dZ = self._probs.copy()
        dZ[np.arange(B), self._y] -= 1.0
        return dZ / B


class SGD:
    """SGD with optional classical momentum."""

    def __init__(
        self,
        params: List[Tuple[np.ndarray, np.ndarray]],
        lr: float = 0.1,
        momentum: float = 0.9,
    ) -> None:
        self.params = params
        self.lr = lr
        self.momentum = momentum
        self.velocities = [np.zeros_like(p) for p, _ in params]

    def step(self) -> None:
        # TODO: Implement momentum update v = mu * v + g; p -= lr * v
        for (p, g), v in zip(self.params, self.velocities):
            v[:] = self.momentum * v + g
            p -= self.lr * v


class AdamW:
    """AdamW optimizer with decoupled weight decay."""

    def __init__(
        self,
        params: List[Tuple[np.ndarray, np.ndarray]],
        lr: float = 3e-3,
        betas: Tuple[float, float] = (0.9, 0.999),
        eps: float = 1e-8,
        weight_decay: float = 1e-2,
    ) -> None:
        self.params = params
        self.lr = lr
        self.beta1, self.beta2 = betas
        self.eps = eps
        self.weight_decay = weight_decay
        self.t = 0
        self.m = [np.zeros_like(p) for p, _ in params]
        self.v = [np.zeros_like(p) for p, _ in params]

    def step(self) -> None:
        # TODO: Implement bias-corrected AdamW step with decoupled weight decay
        self.t += 1
        b1, b2 = self.beta1, self.beta2
        for (p, g), m, v in zip(self.params, self.m, self.v):
            if self.weight_decay > 0.0:
                p *= 1.0 - self.lr * self.weight_decay
            m[:] = b1 * m + (1.0 - b1) * g
            v[:] = b2 * v + (1.0 - b2) * (g * g)
            m_hat = m / (1.0 - b1**self.t)
            v_hat = v / (1.0 - b2**self.t)
            p -= self.lr * m_hat / (np.sqrt(v_hat) + self.eps)


def build_mlp(rng: np.random.Generator, output_scale: float = 0.01) -> Tuple[Dense, ReLU, Dense]:
    """Construct a 64-32-10 MLP with scaled final layer for clean init loss."""
    l1 = Dense(INPUT_DIM, HIDDEN_DIM, rng=rng)
    act = ReLU()
    l2 = Dense(HIDDEN_DIM, NUM_CLASSES, rng=rng, scale=output_scale)
    return l1, act, l2


def check_finite_differences(X: np.ndarray, y: np.ndarray, rng: np.random.Generator) -> float:
    """Verify analytical gradients against central finite differences."""
    l1, act, l2 = build_mlp(rng, output_scale=0.05)
    loss_fn = SoftmaxCrossEntropy()

    logits = l2.forward(act.forward(l1.forward(X)))
    _ = loss_fn.forward(logits, y)
    d_logits = loss_fn.backward()
    l1.backward(act.backward(l2.backward(d_logits)))

    eps = 1e-6
    max_rel_err = 0.0
    for param, grad in l1.params_and_grads() + l2.params_and_grads():
        flat_p = param.ravel()
        flat_g = grad.ravel()
        for idx in range(min(10, flat_p.size)):
            orig = flat_p[idx]
            flat_p[idx] = orig + eps
            loss_up = loss_fn.forward(l2.forward(act.forward(l1.forward(X))), y)
            flat_p[idx] = orig - eps
            loss_down = loss_fn.forward(l2.forward(act.forward(l1.forward(X))), y)
            flat_p[idx] = orig
            num_g = (loss_up - loss_down) / (2.0 * eps)
            denom = max(1e-8, abs(num_g) + abs(flat_g[idx]))
            max_rel_err = max(max_rel_err, abs(num_g - flat_g[idx]) / denom)
    return max_rel_err


def main() -> None:
    rng = np.random.default_rng(SEED)
    X_train, y_train, X_test, y_test = load_digits_split(SEED)

    # Check 1: Loss at initialization should be close to ln(10) ~ 2.3026
    l1, act, l2 = build_mlp(rng, output_scale=0.01)
    loss_fn = SoftmaxCrossEntropy()
    init_loss = loss_fn.forward(l2.forward(act.forward(l1.forward(X_train[:32]))), y_train[:32])
    assert abs(init_loss - math.log(NUM_CLASSES)) < 0.05, f"Unexpected init loss: {init_loss:.4f}"

    # Check 2: Finite-difference gradient check
    grad_err = check_finite_differences(X_train[:8], y_train[:8], np.random.default_rng(SEED))
    assert grad_err < 1e-6, f"Gradient check failed: max_rel_err={grad_err:.2e}"

    # Check 3: Single-batch overfit smoke test
    opt = AdamW(l1.params_and_grads() + l2.params_and_grads(), lr=1e-2, weight_decay=0.0)
    xb, yb = X_train[:8], y_train[:8]
    for _ in range(150):
        loss = loss_fn.forward(l2.forward(act.forward(l1.forward(xb))), yb)
        l1.backward(act.backward(l2.backward(loss_fn.backward())))
        opt.step()
    assert loss < 0.05, f"Single-batch overfit failed: loss={loss:.4f}"

    # TODO: Train a fresh 64-32-10 MLP for 40 epochs on (X_train, y_train)
    # and verify held-out accuracy on (X_test, y_test) reaches ~96.9%+.
    print(
        f"[PASS] Init loss={init_loss:.4f} (ln10={math.log(NUM_CLASSES):.4f}), "
        f"grad_err={grad_err:.2e}, single-batch loss={loss:.4f}, "
        f"train/test shapes={X_train.shape}/{X_test.shape}"
    )


if __name__ == "__main__":
    main()
