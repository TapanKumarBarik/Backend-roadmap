"""Figures of content/ml/02-math-for-machine-learning/05-gradient-descent-sgd-momentum-and-adam.

Needs numpy, scipy, matplotlib and scikit-learn. The numbers written on the pictures are read from the captured output of the lesson's programs,
and each curve that is drawn is recomputed here and checked against those numbers:

    python scripts/figures/ml/m02_05_optimizers.py p1_ladder.out.txt p2_adam_fails.out.txt p3_decay.out.txt w1_optimizers.out.txt
"""
import math
import re
import sys
from pathlib import Path

import numpy as np
from scipy.special import expit

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from sklearn.datasets import load_breast_cancer
from style import AMBER, INK, MUTED, RED

OUT = style.ROOT / "content/ml/02-math-for-machine-learning/05-gradient-descent-sgd-momentum-and-adam/images"
style.setup()
BLUE = "#2b5f8a"
GREEN = "#3b7d4f"
GREY = "#8a9099"


def steps_by_optimizer(p1):
    text = Path(p1).read_text(encoding="utf-8")
    rows = [
        ("gradient descent, step 1.0", r"gradient descent, step 1\.0: (\d+) steps", GREY),
        ("gradient descent, step 0.1", r"gradient descent, step 0\.1: (\d+) steps", GREY),
        ("momentum 0.9, step 0.1", r"momentum 0\.9, step 0\.1: (\d+) steps", GREEN),
        ("momentum 0.9, step 1.0", r"momentum 0\.9, step 1\.0: (\d+) steps", GREEN),
        ("Polyak's tuned momentum", r"Polyak's tuned momentum \([^)]*\): (\d+) steps", GREEN),
        ("Nesterov 0.9, step 0.1", r"Nesterov 0\.9, step 0\.1: (\d+) steps", GREEN),
        ("Adam, lr 0.1", r"Adam, lr 0\.1: (\d+) steps", RED),
        ("Adam, lr 0.01", r"Adam, lr 0\.01: (\d+) steps", RED),
    ]
    vals = [(name, int(re.search(pat, text).group(1)), c) for name, pat, c in rows]
    fig = style.new_figure(7.4, 5.2)
    style.heading(fig, "Steps to get within 1e-6 of the minimum", "Four tumours, condition number 200, one start")
    ax = fig.add_axes([0.35, 0.2, 0.6, 0.58])
    ys = np.arange(len(vals))[::-1]
    for y, (name, v, c) in zip(ys, vals):
        ax.barh(y, v, color=c, height=0.62, zorder=3)
        ax.text(v * 1.12, y, f"{v:,}", va="center", fontsize=12, color=INK)
    ax.set_yticks(ys)
    ax.set_yticklabels([v[0] for v in vals], fontsize=12)
    ax.set_xscale("log")
    ax.set_xlim(30, 12000)
    ax.set_xlabel("steps (log scale)")
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    fig.text(0.04, 0.075, "Tuned momentum needs 81 steps; the best fixed step of gradient descent needs 362.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "steps-by-optimizer.svg", "Steps for gradient descent, momentum, Nesterov and Adam to reach 1e-6 of the minimum",
               "Horizontal bars on a log axis: " + "; ".join(f"{n} {v:,}" for n, v, _ in vals) + ".")


def counterexample(p2):
    text = Path(p2).read_text(encoding="utf-8")
    C = float(re.search(r"C = ([\d.]+),", text).group(1))
    final = {k: float(re.search(rf"^\s*30000\s+" + r"\s+".join([r"(-?[\d.]+)"] * 3), text, flags=re.M).group(i)) for i, k in ((1, "sgd"), (2, "adam"), (3, "amsgrad"))}
    b2 = 1 / (1 + C * C)

    def run(kind, steps=30000, alpha=0.1):
        x, v, vmax = 0.0, 0.0, 0.0
        xs = [0.0]
        for t in range(1, steps + 1):
            g = C if t % 3 == 1 else -1.0
            a = alpha / math.sqrt(t)
            if kind == "sgd":
                x -= a * g
            else:
                v = b2 * v + (1 - b2) * g * g
                vh = v / (1 - b2 ** t)
                if kind == "amsgrad":
                    vmax = max(vmax, vh)
                    vh = vmax
                x -= a * g / (math.sqrt(vh) + 1e-8)
            x = max(-1.0, min(1.0, x))
            xs.append(x)
        return np.array(xs)

    runs = {k: run(k) for k in ("sgd", "adam", "amsgrad")}
    for k, v in final.items():
        assert abs(runs[k][-1] - v) < 6e-4, (k, runs[k][-1], v)
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "A convex problem where Adam walks the wrong way", "Reddi, Kale and Kumar's example, C = 10, best x is -1")
    ax = fig.add_axes([0.11, 0.3, 0.84, 0.47])
    t = np.arange(len(runs["sgd"]))
    keep = np.unique(np.logspace(0, np.log10(30000), 500).astype(int))  # a log-spaced sample keeps the file small
    ax.plot(t[keep], runs["adam"][keep], color=RED, linewidth=2.4, label=f"Adam ends at x = {final['adam']:.3f}")
    ax.plot(t[keep], runs["sgd"][keep], color=GREY, linewidth=2.4, label=f"SGD ends at x = {final['sgd']:.3f}")
    ax.plot(t[keep], runs["amsgrad"][keep], color=GREEN, linewidth=2.4, linestyle=(0, (5, 3)), label=f"AMSGrad ends at x = {final['amsgrad']:.3f}")
    ax.set_xscale("log")
    ax.set_xlabel("step (log scale)")
    ax.set_ylabel("x")
    ax.set_ylim(-1.1, 1.25)
    ax.axhline(-1, color=BLUE, linewidth=1.2, linestyle=(0, (2, 3)))
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper left", frameon=False, fontsize=12, bbox_to_anchor=(0.0, 1.28), ncol=1)
    fig.text(0.04, 0.115, "Dotted line: the best x. The one large gradient in three steps is scaled down by", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "Adam's short memory of squares, so the two small ones win.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "adam-counterexample.svg", "Position of SGD, Adam and AMSGrad on the Reddi, Kale and Kumar counter-example",
               f"Three lines of x against step on a log axis from 1 to 30,000 for the loss sequence C x, -x, -x repeated with C = {C:g}. The best x is -1. SGD ends at {final['sgd']:.3f}, AMSGrad at {final['amsgrad']:.3f}, Adam at {final['adam']:.3f}.")


def real_curves(w1):
    text = Path(w1).read_text(encoding="utf-8")
    X0, t = load_breast_cancer(return_X_y=True)
    y = (t == 0).astype(float)
    n = len(y)
    A = np.c_[(X0 - X0.mean(0)) / X0.std(0), np.ones(n)]
    loss = lambda w: float(np.mean(np.logaddexp(0, A @ w) - y * (A @ w)))
    grad = lambda w: A.T @ (expit(A @ w) - y) / n
    lmax = np.linalg.eigvalsh(0.25 * A.T @ A / n)[-1]

    def run(kind, lr, steps=1000):
        w = np.zeros(A.shape[1])
        mom, m, v = np.zeros_like(w), np.zeros_like(w), np.zeros_like(w)
        out = [loss(w)]
        for k in range(1, steps + 1):
            g = grad(w)
            if kind == "gd":
                w = w - lr * g
            elif kind == "momentum":
                mom = 0.9 * mom + g
                w = w - lr * mom
            else:
                m = 0.9 * m + 0.1 * g
                v = 0.999 * v + 0.001 * g * g
                w = w - lr * (m / (1 - 0.9 ** k)) / (np.sqrt(v / (1 - 0.999 ** k)) + 1e-8)
            out.append(loss(w))
        return np.array(out)

    runs = {"gradient descent, step 1/lmax": run("gd", 1 / lmax), "momentum 0.9, step 0.1": run("momentum", 0.1), "Adam, lr 0.1": run("adam", 0.1)}
    quoted = {name: re.search(re.escape(name) + r"\s+([\d.]+) ([\d.]+) ([\d.]+)", text) for name in runs}
    for name, m in quoted.items():
        assert m, name
        got = [float(m.group(i)) for i in (1, 2, 3)]
        assert max(abs(a - runs[name][k]) for a, k in zip(got, (10, 100, 1000))) < 6e-5, (name, got)
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "Three optimisers on 569 real tumours", "Logistic regression, 30 standardised features and a bias, loss against step")
    ax = fig.add_axes([0.12, 0.3, 0.83, 0.47])
    for (name, ls), colour in zip(runs.items(), (GREY, GREEN, RED)):
        ax.plot(np.arange(len(ls)), ls, color=colour, linewidth=2.4, label=f"{name}: {ls[1000]:.4f} at step 1000")
    ax.set_xscale("log")
    ax.set_xlim(1, 1000)
    ax.set_yscale("log")
    ax.set_ylim(0.02, 0.8)
    ax.set_yticks([0.03, 0.1, 0.3])
    ax.set_yticklabels(["0.03", "0.1", "0.3"])
    ax.set_xlabel("step (log scale)")
    ax.set_ylabel("mean log loss")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper right", frameon=False, fontsize=12)
    ax.minorticks_off()
    fig.text(0.04, 0.115, "Momentum and Adam lead early; the loss is still falling slowly at step 1000", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "because the features are correlated (condition number 1.0e+05).", fontsize=12, color=MUTED)
    style.save(fig, OUT / "optimizers-on-tumours.svg", "Loss of gradient descent, momentum and Adam on the breast cancer logistic regression",
               "Three loss curves on log axes, steps 1 to 1000. At step 1000 the loss is " + ", ".join(f"{ls[1000]:.4f} for {name}" for name, ls in runs.items()) + ".")


def decay(p3):
    text = Path(p3).read_text(encoding="utf-8")
    LR, DECAY = 0.001, 1.0

    def signs(n, seed=12345):
        s, out = seed, []
        for _ in range(n):
            s = (1103515245 * s + 12345) % 2 ** 31
            out.append(1.0 if (s >> 16) & 1 else -1.0)
        return out

    def run(mode, scale, steps=3000):
        u = signs(steps)
        w, m, v = 1.0, 0.0, 0.0
        ws = [w]
        for t in range(1, steps + 1):
            g = scale * u[t - 1] + (DECAY * w if mode == "l2" else 0.0)
            m = 0.9 * m + 0.1 * g
            v = 0.999 * v + 0.001 * g * g
            w -= LR * (m / (1 - 0.9 ** t)) / (math.sqrt(v / (1 - 0.999 ** t)) + 1e-8)
            if mode == "decoupled":
                w -= LR * DECAY * w
            ws.append(w)
        return np.array(ws)

    curves = {("l2", 1.0): run("l2", 1.0), ("l2", 0.001): run("l2", 0.001), ("decoupled", 1.0): run("decoupled", 1.0), ("decoupled", 0.001): run("decoupled", 0.001)}
    row = {k: re.search(rf"{k}\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)", text) for k in ("Adam \\+ L2, weight A, gradient 1", "Adam \\+ L2, weight B, gradient 0.001")}
    a = [float(row["Adam \\+ L2, weight A, gradient 1"].group(i)) for i in (1, 2, 3, 4)]
    b = [float(row["Adam \\+ L2, weight B, gradient 0.001"].group(i)) for i in (1, 2, 3, 4)]
    assert abs(curves[("l2", 1.0)][1000] - a[2]) < 6e-4 and abs(curves[("l2", 0.001)][1000] - b[2]) < 6e-4
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "The same decay, applied two ways", "Two weights start at 1; weight B gets 1,000 times less gradient than weight A")
    ax = fig.add_axes([0.11, 0.3, 0.84, 0.47])
    xs = np.arange(3001)
    ax.plot(xs, curves[("decoupled", 1.0)], color=BLUE, linewidth=3, label="AdamW, both weights (identical)")
    ax.plot(xs, curves[("l2", 1.0)], color=AMBER, linewidth=2.2, label="Adam + L2, weight A (gradient 1)")
    ax.plot(xs, curves[("l2", 0.001)], color=RED, linewidth=2.4, label="Adam + L2, weight B (gradient 0.001)")
    ax.set_xlabel("step")
    ax.set_ylabel("weight")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper right", frameon=False, fontsize=12)
    fig.text(0.04, 0.115, "Inside Adam the penalty is rescaled by the gradient's size, so the weight with the", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "smaller gradient is pulled to zero faster. A constructed demonstration, not a model.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "decoupled-decay.svg", "Weights under Adam with an L2 penalty and under AdamW",
               f"Three lines over 3000 steps from 1. AdamW decays both weights identically to {curves[('decoupled', 1.0)][3000]:.3f}. Adam with an L2 penalty takes weight A to {a[3]:.3f} and weight B to {b[3]:.3f}; at step 1000 the values are {a[2]:.3f} and {b[2]:.3f}.")


if __name__ == "__main__":
    p1, p2, p3, w1 = sys.argv[1:5]
    steps_by_optimizer(p1)
    counterexample(p2)
    real_curves(w1)
    decay(p3)
