"""Figures of content/neural-networks/00-perceptrons-mlps-and-backpropagation/02-activation-functions-sigmoid-tanh-relu-gelu-swiglu.

Needs numpy, scipy and matplotlib. The numbers written on the pictures are read from the captured output of the lesson's programs (scripts/figures/nn/captured/n00_02/),
so the picture and the text are the same run. Nothing here is random: a figure drawn twice is the same file.

    python scripts/figures/nn/n00_02_activations.py
"""
import math
import os
import re
import sys
from pathlib import Path

import numpy as np
from scipy.special import erf

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ml"))
import matplotlib.pyplot as plt
import style
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch
from style import AMBER, AMBER_TEXT, INK, MUTED, RED, RULE, SUBTLE

MODULE = style.ROOT / "content/neural-networks/00-perceptrons-mlps-and-backpropagation/02-activation-functions-sigmoid-tanh-relu-gelu-swiglu"
OUT = MODULE / "images"
CAPTURED = Path(__file__).resolve().parent / "captured" / "n00_02"
PNG = os.environ.get("NN_PNG_DIR")  # set to also write a PNG of each figure for a look
style.setup()
BLUE = "#2b5f8a"
GREEN = "#3b7d4f"


def save(fig, name, title, desc):
    if PNG:
        fig.savefig(Path(PNG) / (name[:-4] + ".png"), dpi=110)
    style.save(fig, OUT / name, title, desc)


def captured(name):
    return (CAPTURED / name).read_text(encoding="utf-8")


def sigmoid(z):
    return 1.0 / (1.0 + np.exp(-z))


def phi(z):
    return np.exp(-0.5 * z * z) / math.sqrt(2 * math.pi)


def cdf(z):
    return 0.5 * (1.0 + erf(z / math.sqrt(2.0)))


FUNCS = [
    ("sigmoid", lambda z: sigmoid(z), lambda z: sigmoid(z) * (1 - sigmoid(z))),
    ("tanh", np.tanh, lambda z: 1 - np.tanh(z) ** 2),
    ("ReLU", lambda z: np.maximum(0, z), lambda z: (z > 0) * 1.0),
    ("leaky ReLU (0.01)", lambda z: np.where(z > 0, z, 0.01 * z), lambda z: np.where(z > 0, 1.0, 0.01)),
    ("GELU", lambda z: z * cdf(z), lambda z: cdf(z) + z * phi(z)),
    ("SiLU", lambda z: z * sigmoid(z), lambda z: sigmoid(z) * (1 + z * (1 - sigmoid(z)))),
]


def flat_stretches(z, d, limit=0.05):
    """The stretches of z where the slope is smaller than `limit` in size, as (from, to) pairs: the rule the lab uses."""
    flat = np.abs(d) < limit
    out, start = [], None
    for i, on in enumerate(flat):
        if on and start is None:
            start = z[i]
        if not on and start is not None:
            out.append((start, z[i - 1]))
            start = None
    if start is not None:
        out.append((start, z[-1]))
    return out


def functions_and_slopes():
    z = np.linspace(-8, 8, 1601)
    fig = style.new_figure(7.4, 6.4)
    style.heading(fig, "Six activations and their slopes", "Black: f(z). Amber: the slope. Shaded: where the slope is smaller than 0.05 in size")
    for k, (name, f, df) in enumerate(FUNCS):
        row, col = divmod(k, 3)
        ax = fig.add_axes([0.075 + col * 0.325, 0.54 - row * 0.4, 0.27, 0.28])
        d = df(z)
        for a, b in flat_stretches(z, d):
            ax.axvspan(a, b, color=AMBER, alpha=0.22, lw=0)
        ax.axhline(0, color=RULE, lw=1)
        ax.plot(z, np.clip(f(z), -2, 3), color=INK, lw=2.4)
        ax.plot(z, d, color=AMBER_TEXT, lw=2.4)
        ax.set_xlim(-8, 8)
        ax.set_ylim(-1.5, 3)
        ax.set_xticks([-6, 0, 6])
        ax.set_yticks([-1, 0, 1, 2, 3] if col == 0 else [])
        ax.set_title(name, fontsize=12, fontweight="bold", loc="left", pad=6)
        stretches = flat_stretches(z, d)
        far = [s for s in stretches if s[0] <= -7.99 or s[1] >= 7.99]
        note = ""
        if name in ("sigmoid", "tanh"):
            note = f"flat beyond |z| = {stretches[1][0]:.1f}"
        elif name == "ReLU":
            note = "slope exactly 0 below 0"
        elif name.startswith("leaky"):
            note = "slope 0.01 below 0"
        elif name == "GELU":
            note = f"flat below {far[0][1]:.1f}"
        elif name == "SiLU":
            note = f"flat below {far[0][1]:.1f}"
        ax.text(0.04, 0.97, note, transform=ax.transAxes, ha="left", va="top", fontsize=11, color=MUTED)
    save(fig, "activations-and-slopes.svg", "Six activation functions and their slopes",
         "Six small plots for z from minus 8 to 8: sigmoid, tanh, ReLU, leaky ReLU, GELU and SiLU. Each shows the function in black and its slope in amber, with the stretches where the slope is smaller than 0.05 in size shaded. "
         "Sigmoid has a largest slope of 0.25 and is flat beyond about 2.9 either way; tanh has a largest slope of 1 and is flat beyond about 2.2; ReLU has slope exactly 0 below 0 and 1 above; GELU and SiLU dip below 0 and are flat far to the left.")


def rows(text, header, ncols):
    """The numeric rows that follow the line starting with `header`."""
    lines = text.splitlines()
    start = next(i for i, l in enumerate(lines) if l.startswith(header)) + 1
    out = []
    for l in lines[start:]:
        parts = l.split()
        if len(parts) != ncols + 1:
            break
        try:
            out.append([float(p) for p in parts])
        except ValueError:
            break
    return np.array(out)


def gradient_and_depth():
    w1 = captured("w1.out.txt")
    w2 = captured("w1.out.txt")
    norms = rows(w1, "layer     sigmoid", 4)  # layer, sigmoid, tanh, relu, gelu
    assert norms.shape == (11, 5)
    depth = rows(w2, "hidden layers", 3)  # depth, sigmoid, tanh, relu
    assert depth.shape == (7, 4)
    fig = style.new_figure(7.4, 4.9)
    style.heading(fig, "Where the gradient goes, and what training reaches", "Digits (1,797 images), layers 64 wide, full-batch SGD at learning rate 0.1")
    left = fig.add_axes([0.105, 0.22, 0.38, 0.55])
    right = fig.add_axes([0.6, 0.22, 0.37, 0.55])
    colors = {"sigmoid": RED, "tanh": BLUE, "relu": INK, "gelu": GREEN}
    for j, name in enumerate(["sigmoid", "tanh", "relu", "gelu"], start=1):
        left.semilogy(norms[:, 0], norms[:, j], color=colors[name], lw=2.6, marker="o", ms=4.5, label=name if name != "relu" else "ReLU")
    left.set_xlabel("layer (1 = next to the input)")
    left.set_ylabel("norm of the weight gradient")
    left.set_xticks([1, 3, 5, 7, 9, 11])
    left.set_ylim(3e-7, 3)
    left.grid(True)
    left.set_axisbelow(True)
    left.legend(loc="lower right", frameon=False, fontsize=11, handlelength=1.2, borderaxespad=0.1)
    ratio = norms[0, 1] / norms[-1, 1]
    left.annotate(f"layer 1 is {ratio:.0e}\nof layer 11", xy=(1, norms[0, 1]), xytext=(1.7, 6e-6), fontsize=11, color=RED,
                  arrowprops={"arrowstyle": "-|>", "color": RED, "lw": 1.2, "shrinkB": 3})
    for j, name in enumerate(["sigmoid", "tanh", "relu"], start=1):
        right.plot(depth[:, 0], depth[:, j], color=colors[name], lw=2.6, marker="o", ms=4.5, label=name if name != "relu" else "ReLU")
    right.set_xlabel("hidden layers")
    right.set_ylabel("test accuracy after 500 steps")
    right.set_ylim(0, 1.04)
    right.set_xticks([1, 2, 4, 6, 8, 10])
    right.grid(True)
    right.set_axisbelow(True)
    right.text(10, 0.102 + 0.07, "0.10", color=RED, fontsize=11, ha="right", fontweight="bold")
    fig.text(0.04, 0.075, "Left: ten hidden layers, one batch of 256 images, at initialisation. Right: one seed per point.", fontsize=11, color=MUTED)
    fig.text(0.04, 0.03, "Sigmoid and tanh start from Glorot weights, ReLU and GELU from He weights.", fontsize=11, color=MUTED)
    save(fig, "gradient-by-layer-and-depth.svg", "Gradient size by layer and accuracy by depth",
         "Left: the norm of the weight gradient in each of 11 layers of a ten-hidden-layer network at initialisation, on a log scale. For sigmoid it falls from 0.75 at the output layer to 5.3e-07 at the input layer; tanh, ReLU and GELU stay within a factor of 3 of each other from layer to layer. "
         "Right: test accuracy on the digits after 500 steps against the number of hidden layers: sigmoid falls from 0.91 with one layer to 0.10 (chance) from four layers, while tanh and ReLU stay between 0.95 and 0.98.")


def dead_units():
    text = captured("w3.out.txt")
    data = []
    for m in re.finditer(r"^\s*([\d.]+)\s+(ReLU|leaky 0\.01)\s+(\d)\s+(\S+)\s+(\d+) / (\d+)\s+([\d.]+)\s*$", text, flags=re.M):
        lr, act, seed, loss, d1, d2, acc = m.groups()
        data.append((float(lr), act, int(seed), float("nan") if loss == "nan" else float(loss), int(d1), int(d2), float(acc)))
    assert len(data) == 18, len(data)
    fig = style.new_figure(7.4, 4.6)
    style.heading(fig, "Units that never fire on the training set", "64 -> 64 -> 64 -> 10 on the digits, 300 steps of SGD; one mark per seed")
    ax = fig.add_axes([0.095, 0.22, 0.88, 0.58])
    lrs = [0.1, 1.0, 2.0]
    xs = {}
    for g, lr in enumerate(lrs):
        xs[(lr, "ReLU")] = g * 3 - 0.55
        xs[(lr, "leaky 0.01")] = g * 3 + 0.55
    for lr, act, seed, loss, d1, d2, acc in data:
        failed = not (loss < 0.5)
        x = xs[(lr, act)] + (seed - 1) * 0.16
        color = INK if act == "ReLU" else AMBER_TEXT
        if failed:
            ax.plot([x], [d1], marker="X", color=RED, ms=10, mec=style.PAPER, mew=1, zorder=4)
        else:
            ax.plot([x], [d1], marker="o", color=color, ms=8, mec=style.PAPER, mew=1, zorder=4)
    for lr in lrs:
        for act, col in (("ReLU", INK), ("leaky 0.01", AMBER_TEXT)):
            ax.text(xs[(lr, act)], -6.5, act.replace(" 0.01", ""), ha="center", va="top", fontsize=11, color=col, fontweight="bold")
    ax.set_xticks([0, 3, 6])
    ax.set_xticklabels([f"learning rate {lr:g}" for lr in lrs], fontsize=12)
    ax.tick_params(axis="x", pad=26)
    ax.set_ylabel("first-layer units never active (of 64)")
    ax.set_ylim(0, 66)
    ax.set_xlim(-1.5, 7.5)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.plot([], [], "o", color=INK, label="trained (final loss below 0.5)")
    ax.plot([], [], "X", color=RED, label="failed (loss 2.30, NaN or above 0.5)")
    ax.legend(loc="upper left", frameon=False, fontsize=11, borderaxespad=0.2)
    fig.text(0.04, 0.045, "Counted on the 1,347 training images after training: never active = input not above 0 for any of them.", fontsize=11, color=MUTED)
    save(fig, "units-never-active.svg", "First-layer units that never fire, ReLU against leaky ReLU, at three learning rates",
         "A dot chart of how many of 64 first-layer units never fire on the training images after 300 steps, for ReLU and leaky ReLU with three seeds each at learning rates 0.1, 1.0 and 2.0. "
         "At 0.1 one to four units are inactive and all six runs train. At 1.0 between 22 and 47 are inactive and one ReLU run fails with the loss stuck at 2.30. At 2.0 every ReLU run fails, two leaky runs diverge to NaN and the third ends at a loss of 1.3.")


def box(ax, x, y, w, h, text, fc="#ffffff", ec=INK, size=11.5, bold=False, color=INK):
    ax.add_patch(FancyBboxPatch((x - w / 2, y - h / 2), w, h, boxstyle="round,pad=0.008,rounding_size=0.015", facecolor=fc, edgecolor=ec, linewidth=1.5))
    ax.text(x, y, text, ha="center", va="center", fontsize=size, color=color, fontweight="bold" if bold else "normal", linespacing=1.3)


def arrow(ax, a, b):
    ax.add_patch(FancyArrowPatch(a, b, arrowstyle="-|>", mutation_scale=14, color=INK, lw=1.4, shrinkA=0, shrinkB=0))


def swiglu_block():
    text = captured("w4.out.txt")
    m = re.search(r"d_model 4096: .*?\n\s+plain FFN ([\d,]+) parameters; SwiGLU at (\d+): ([\d,]+)", text)
    plain, width, swi = m.groups()
    fig = style.new_figure(7.4, 5.6)
    style.heading(fig, "A SwiGLU feed-forward block", "Three matrices instead of two: the hidden width shrinks to match")
    ax = fig.add_axes([0, 0.2, 1, 0.66])
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")
    box(ax, 0.5, 0.93, 0.34, 0.09, "x   (B, d)", bold=True)
    box(ax, 0.25, 0.73, 0.3, 0.115, "x W\nW is (d, d_ff)")
    box(ax, 0.75, 0.73, 0.3, 0.115, "x V\nV is (d, d_ff)")
    arrow(ax, (0.44, 0.885), (0.3, 0.78))
    arrow(ax, (0.56, 0.885), (0.7, 0.78))
    box(ax, 0.25, 0.53, 0.3, 0.09, "SiLU(x W)", fc="#f3ece1", ec=AMBER_TEXT, color=AMBER_TEXT, bold=True)
    arrow(ax, (0.25, 0.68), (0.25, 0.575))
    box(ax, 0.5, 0.36, 0.4, 0.115, "SiLU(x W)  *  (x V)\n(B, d_ff), element by element", fc="#f3ece1", ec=AMBER_TEXT)
    arrow(ax, (0.3, 0.485), (0.4, 0.42))
    arrow(ax, (0.75, 0.67), (0.6, 0.42))
    box(ax, 0.5, 0.19, 0.3, 0.115, "(...) W2\nW2 is (d_ff, d)")
    arrow(ax, (0.5, 0.3), (0.5, 0.25))
    box(ax, 0.5, 0.04, 0.3, 0.07, "output   (B, d)", bold=True)
    arrow(ax, (0.5, 0.132), (0.5, 0.078))
    fig.text(0.04, 0.115, f"d = 4096: a plain feed-forward block with d_ff = 4d has {plain} weights.", fontsize=11.5, color=INK)
    fig.text(0.04, 0.07, f"Three matrices at d_ff = {width} (floor of 8d/3) have {swi}.", fontsize=11.5, color=INK)
    fig.text(0.04, 0.025, "No biases in either count. Both numbers are printed by the lesson's last program.", fontsize=11, color=MUTED)
    save(fig, "swiglu-block.svg", "The shapes inside a SwiGLU feed-forward block",
         "A flow diagram. The input x of shape B by d is multiplied by two matrices W and V of shape d by d_ff. The first product goes through SiLU, then the two results are multiplied element by element, and a third matrix W2 of shape d_ff by d maps the result back to B by d. "
         f"With d = 4096 and d_ff = {width} the three matrices hold {swi} weights, against {plain} for a plain block with d_ff = 4d.")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    functions_and_slopes()
    gradient_and_depth()
    dead_units()
    swiglu_block()
