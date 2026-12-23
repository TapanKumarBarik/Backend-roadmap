"""Figures of content/neural-networks/00-perceptrons-mlps-and-backpropagation/06-backpropagation-step-by-step-derivation.

Needs numpy, matplotlib, scikit-learn and torch (the digits program uses the last two). Nothing here computes a number of its own: every figure runs one of the
lesson's own programs (found by the first line of its docstring in the README) and draws what that program printed or left in its variables, so a figure
and the lesson's "Observed output" can never disagree. Build the lesson first.

    python scripts/figures/nn/n00_06_backprop.py
"""
import contextlib
import io
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ml"))
import matplotlib.pyplot as plt
import style
from matplotlib.patches import Ellipse
from style import AMBER_TEXT, INK, MUTED, PAPER, SUBTLE

MODULE = style.ROOT / "content/neural-networks/00-perceptrons-mlps-and-backpropagation/06-backpropagation-step-by-step-derivation"
OUT = MODULE / "images"
style.setup()
README = (MODULE / "README.md").read_text(encoding="utf-8")


def run_block(first_line):
    """Run the lesson's python block whose docstring starts with `first_line`; return its variables and what it printed."""
    match = re.search(r"```python\n(\"\"\"" + re.escape(first_line) + r".*?)```", README, flags=re.S)
    if not match:
        raise SystemExit(f"the program starting {first_line!r} is not in the lesson's README: build the lesson first")
    buffer = io.StringIO()
    namespace = {"__name__": "lesson"}
    with contextlib.redirect_stdout(buffer):
        exec(compile(match.group(1), "lesson-program", "exec"), namespace)
    return namespace, buffer.getvalue()


def f3(v):
    return f"{v:.3f}".replace("-", "\u2212")


def network():
    ns, _ = run_block("Backpropagation on a 2-2-1 network")
    x, a1, a2, d1, d2, grads = ns["X"], ns["a1"], ns["a2"], ns["delta1"], ns["delta2"], ns["grads"]
    fig = style.new_figure(7, 5.2)
    style.heading(fig, "The 2-2-1 network: values forward, error signals back", "inputs 1.0 and 0.5, target y = 1, sigmoid units")
    ax = fig.add_axes([0.02, 0.02, 0.96, 0.82])
    ax.set_xlim(0, 100)
    ax.set_ylim(-5, 100)
    ax.axis("off")
    pos = {"x0": (13, 64), "x1": (13, 28), "h0": (50, 64), "h1": (50, 28), "o": (87, 46)}
    edges = [("x0", "h0", 0), ("x0", "h1", 1), ("x1", "h0", 2), ("x1", "h1", 3), ("h0", "o", 6), ("h1", "o", 7)]
    biggest = max(abs(g) for g in grads)
    for a, b, k in edges:
        (xa, ya), (xb, yb) = pos[a], pos[b]
        ax.plot([xa, xb], [ya, yb], color=AMBER_TEXT if grads[k] > 0 else SUBTLE, lw=1.5 + 8 * abs(grads[k]) / biggest, solid_capstyle="round", zorder=1)
    radius = 7.4
    # the axes are 6.72 by 4.26 inches for 100 by 100 data units, so a round node needs a different width and height in data units
    for name, (px, py) in pos.items():
        ax.add_patch(Ellipse((px, py), 2 * radius, 2 * radius * 6.72 / 4.26, facecolor=PAPER, edgecolor=INK, lw=2.2, zorder=3))
    for name, value in (("x0", x[0]), ("x1", x[1]), ("h0", a1[0]), ("h1", a1[1]), ("o", a2)):
        ax.text(*pos[name], f"{value:.3f}" if name not in ("x0", "x1") else f"{value:.1f}", ha="center", va="center", fontsize=13, fontweight="bold", color=INK, zorder=4)
    for name, value in (("h0", d1[0]), ("h1", d1[1]), ("o", d2)):
        px, py = pos[name]
        ax.text(px, py + radius * 6.72 / 4.26 + 4, f"\u03b4 = {f3(value)}", ha="center", va="center", fontsize=13, fontweight="bold", color=AMBER_TEXT)
    for px, label in ((13, "input"), (50, "hidden"), (87, "output")):
        ax.text(px, 95, label, ha="center", va="center", fontsize=12, color=MUTED)
    ax.text(3, 5, "a = value after the sigmoid", ha="left", va="center", fontsize=12, color=MUTED)
    ax.text(3, -1.5, "\u03b4 = derivative of the loss with respect to z", ha="left", va="center", fontsize=12, color=AMBER_TEXT)
    ax.text(87, 26, "loss 0.601", ha="center", va="center", fontsize=12, color=INK)
    ax.text(3, 11, "line width: size of the gradient (amber positive, grey negative)", ha="left", va="center", fontsize=12, color=MUTED)
    style.save(fig, OUT / "network-221-values-and-deltas.svg", "The 2-2-1 network with its values and error signals",
               f"The 2-2-1 network of the lesson. Inputs 1.0 and 0.5 feed two hidden units with activations {a1[0]:.3f} and {a1[1]:.3f}, which feed one output of {a2:.3f}. "
               f"Above the units are the error signals: {f3(d2)} at the output, {f3(d1[0])} and {f3(d1[1])} at the hidden units. Line widths show the sizes of the nine gradients.")


def nudge():
    _, printed = run_block("How small should the nudge")
    rows = [tuple(float(v) for v in m.groups()) for m in re.finditer(r"^\s+1e-(\d+)\s+([\d.e+-]+)\s+([\d.e+-]+)$", printed, flags=re.M)]
    eps = [10.0 ** -r[0] for r in rows]
    one = [r[1] for r in rows]
    central = [r[2] for r in rows]
    fig = style.new_figure(7, 4.9)
    style.heading(fig, "How small should the nudge of a gradient check be?", "error of the finite-difference slope against backpropagation, one weight")
    ax = fig.add_axes([0.13, 0.14, 0.83, 0.68])
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.loglog(eps, one, color=SUBTLE, lw=3, marker="s", markersize=7, zorder=3)
    ax.loglog(eps, central, color=INK, lw=3, marker="o", markersize=7, zorder=4)
    best = int(np.argmin(central))
    ax.annotate(f"best central: {central[best]:.1e}\nat a nudge of 1e-{round(-np.log10(eps[best])):d}", xy=(eps[best], central[best]), xytext=(1.2e-6, 4e-12), fontsize=12, color=INK,
                ha="left", va="center", arrowprops={"arrowstyle": "-|>", "color": INK, "lw": 1.3, "shrinkB": 6})
    ax.text(1.6e-8, 3e-3, "one-sided", color=MUTED, fontsize=13, fontweight="bold", ha="center")
    ax.text(1e-12, 4e-7, "central", color=INK, fontsize=13, fontweight="bold", ha="center")
    ax.invert_xaxis()
    ax.set_xlabel("size of the nudge (smaller to the right)")
    ax.set_ylabel("absolute error of the slope")
    ax.set_xticks([1e-1, 1e-3, 1e-5, 1e-7, 1e-9, 1e-11, 1e-13])
    ax.minorticks_off()
    style.save(fig, OUT / "nudge-size-gradient-check.svg", "Error of a finite-difference gradient against the size of the nudge",
               "Log-log chart of the error of a finite-difference gradient against the size of the nudge from 0.1 to 1e-14. The one-sided error falls with the nudge down to about 1e-7 "
               f"and then rises; the central error falls faster, bottoms out at about {central[best]:.0e} near a nudge of 1e-5, and then rises as rounding takes over.")


def layers():
    ns, _ = run_block("How big is the gradient of each layer")
    sig = [float(v) for v in ns["sig"]]
    rel = [float(v) for v in ns["rel"]]
    layer = list(range(1, len(sig) + 1))
    fig = style.new_figure(7, 4.7)
    style.heading(fig, "The gradient of each layer, ten hidden layers deep", "norm of dL/dW per layer, layer 1 nearest the input")
    ax = fig.add_axes([0.13, 0.15, 0.83, 0.67])
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.semilogy(layer, rel, color=INK, lw=3, marker="o", markersize=7, zorder=4)
    ax.semilogy(layer, sig, color=AMBER_TEXT, lw=3, marker="s", markersize=7, zorder=4)
    ax.text(5.5, 12, "ReLU, He initialisation", color=INK, fontsize=13, fontweight="bold", ha="center")
    ax.text(5.2, 3.0e-7, "sigmoid", color=AMBER_TEXT, fontsize=13, fontweight="bold", ha="center")
    ax.annotate(f"{sig[0]:.0e}", xy=(1, sig[0]), xytext=(1.8, 3e-6), fontsize=12, color=AMBER_TEXT, arrowprops={"arrowstyle": "-|>", "color": AMBER_TEXT, "lw": 1.2, "shrinkB": 5})
    ax.annotate(f"{sig[-1]:.2f}", xy=(11, sig[-1]), xytext=(9.0, 2e-3), fontsize=12, color=AMBER_TEXT, arrowprops={"arrowstyle": "-|>", "color": AMBER_TEXT, "lw": 1.2, "shrinkB": 5})
    ax.set_ylim(1e-8, 2e2)
    ax.set_xlim(0.5, 11.5)
    ax.set_xticks(layer)
    ax.set_xlabel("layer")
    ax.set_ylabel("gradient norm")
    ax.minorticks_off()
    style.save(fig, OUT / "layer-gradient-norms-sigmoid-vs-relu.svg", "Gradient norm of each layer, sigmoid against ReLU",
               f"Chart on a logarithmic axis of the gradient norm of each of 11 layers of a 10-hidden-layer network. With sigmoid hidden units it rises from {sig[0]:.0e} at layer 1 to "
               f"{sig[-1]:.2f} at layer 11, a factor of more than a million; with ReLU hidden units it stays between {min(rel):.1f} and {max(rel):.1f}.")


def digits():
    ns, _ = run_block("Train a 64-32-10 network")
    history = ns["history"]
    epoch = [h[0] for h in history]
    loss = [h[1] for h in history]
    train = [h[2] for h in history]
    test = [h[3] for h in history]
    fig = style.new_figure(7, 4.2)
    style.heading(fig, "Training a 64-32-10 network on the 8 \u00d7 8 digits", "hand-written backpropagation, 1,347 training and 450 held-out images")
    left = fig.add_axes([0.10, 0.15, 0.38, 0.64])
    right = fig.add_axes([0.60, 0.15, 0.37, 0.64])
    for ax in (left, right):
        ax.grid(True)
        ax.set_axisbelow(True)
        ax.set_xlabel("epoch")
        ax.set_xticks([0, 10, 20, 30])
    left.plot(epoch, loss, color=AMBER_TEXT, lw=3, zorder=4)
    left.set_ylabel("training loss")
    left.set_ylim(0, 2.5)
    left.text(0.97, 0.9, f"{loss[0]:.2f} \u2192 {loss[-1]:.2f}", transform=left.transAxes, ha="right", va="top", fontsize=12, color=AMBER_TEXT, fontweight="bold")
    right.plot(epoch, train, color=INK, lw=3, zorder=4)
    right.plot(epoch, test, color=AMBER_TEXT, lw=3, zorder=4)
    right.set_ylabel("accuracy")
    right.set_ylim(0, 1.05)
    right.text(29, 0.34, f"train {train[-1]:.3f}", ha="right", va="center", fontsize=12, color=INK, fontweight="bold")
    right.text(29, 0.2, f"held out {test[-1]:.3f}", ha="right", va="center", fontsize=12, color=AMBER_TEXT, fontweight="bold")
    style.save(fig, OUT / "digits-training-curves.svg", "Training curves of a 64-32-10 network on the digits",
               f"Two panels over 30 epochs. Left: the training loss falls from {loss[0]:.2f} to {loss[-1]:.2f}. Right: accuracy on the training images and on the 450 held-out images "
               f"rises from about {train[0]:.2f} to {train[-1]:.2f} and {test[-1]:.2f}.")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    network()
    nudge()
    layers()
    digits()
