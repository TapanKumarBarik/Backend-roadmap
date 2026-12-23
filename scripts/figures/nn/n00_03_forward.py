"""Figures of content/neural-networks/00-perceptrons-mlps-and-backpropagation/03-forward-pass-as-matrix-multiplication.

Needs numpy and matplotlib. The numbers written on the pictures are read from the captured output of the lesson's programs (scripts/figures/nn/captured/n00_03/),
so the picture and the text are the same run. The one exception is the right-hand panel of the throughput figure: those six points are Table 4 of
Jouppi et al., "In-Datacenter Performance Analysis of a Tensor Processing Unit", arXiv:1704.04760 (MLP0, 99th-percentile response time and inferences per second).
Nothing here is random: a figure drawn twice is the same file.

    python scripts/figures/nn/n00_03_forward.py
"""
import os
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ml"))
import matplotlib.pyplot as plt
import style
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch, Rectangle
from style import AMBER, AMBER_TEXT, INK, MUTED, RED, RULE, SUBTLE

MODULE = style.ROOT / "content/neural-networks/00-perceptrons-mlps-and-backpropagation/03-forward-pass-as-matrix-multiplication"
OUT = MODULE / "images"
CAPTURED = Path(__file__).resolve().parent / "captured" / "n00_03"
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


def box(ax, x, y, w, h, text, fc="#ffffff", ec=INK, size=11.5, bold=False, color=INK):
    ax.add_patch(FancyBboxPatch((x - w / 2, y - h / 2), w, h, boxstyle="round,pad=0.008,rounding_size=0.015", facecolor=fc, edgecolor=ec, linewidth=1.5))
    ax.text(x, y, text, ha="center", va="center", fontsize=size, color=color, fontweight="bold" if bold else "normal", linespacing=1.3)


def arrow(ax, a, b):
    ax.add_patch(FancyArrowPatch(a, b, arrowstyle="-|>", mutation_scale=14, color=INK, lw=1.4, shrinkA=0, shrinkB=0))


def shape_chain():
    text = captured("w2.out.txt")
    widths = [int(v) for v in re.search(r"widths \[([\d, ]+)\]", text).group(1).split(",")]
    batch = int(re.search(r"batch (\d+)", text).group(1))
    params_total = int(re.search(r"parameters: ([\d,]+)", text).group(1).replace(",", ""))
    macs_total = int(re.search(r"multiply-adds per batch: ([\d,]+)", text).group(1).replace(",", ""))
    params = [a * b + b for a, b in zip(widths, widths[1:])]
    macs = [batch * a * b for a, b in zip(widths, widths[1:])]
    assert sum(params) == params_total and sum(macs) == macs_total, (sum(params), sum(macs))
    fig = style.new_figure(7.4, 6.6)
    style.heading(fig, "One batch through a 64-256-128-10 network", f"Every row is a sample; every layer is Z = A W + b with {batch} rows")
    ax = fig.add_axes([0, 0.13, 1, 0.73])
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")
    ys = [0.92, 0.66, 0.40, 0.14]
    names = ["X", "A1", "A2", "Z3"]
    labels = [f"X   ({batch}, {widths[0]})", f"A1 = ReLU(Z1)   ({batch}, {widths[1]})", f"A2 = ReLU(Z2)   ({batch}, {widths[2]})", f"Z3   ({batch}, {widths[3]})   the logits"]
    for y, lab in zip(ys, labels):
        box(ax, 0.235, y, 0.43, 0.095, lab, bold=True, fc="#ffffff", size=11)
    for k in range(3):
        a, b = widths[k], widths[k + 1]
        y0, y1 = ys[k] - 0.0475, ys[k + 1] + 0.0475
        arrow(ax, (0.235, y0), (0.235, y1))
        ax.text(0.50, (y0 + y1) / 2, f"layer {k + 1}:  @ W{k + 1} ({a}, {b})  + b{k + 1} ({b},)\n{params[k]:,} parameters\n{macs[k]:,} multiply-adds", ha="left", va="center", fontsize=11.5, color=AMBER_TEXT, linespacing=1.45)
        ax.add_patch(Rectangle((0.475, y1 + 0.012), 0.006, y0 - y1 - 0.024, facecolor=AMBER, edgecolor="none"))
    fig.text(0.04, 0.085, f"Total: {params_total:,} parameters ({params_total * 4 / 1024:.1f} KiB), {macs_total:,} multiply-adds.", fontsize=11.5, color=INK)
    fig.text(0.04, 0.045, "Inner sizes agree: (B, a) @ (a, b) gives (B, b). The bias is added to every row.", fontsize=11, color=MUTED)
    fig.text(0.04, 0.012, "Counts as printed by the lesson's memory program (float32).", fontsize=11, color=MUTED)
    save(fig, "shapes-through-the-network.svg", "The shape of every tensor in one forward pass",
         f"A vertical chain of four tensors for a batch of {batch}: X is {batch} by {widths[0]}, A1 is {batch} by {widths[1]}, A2 is {batch} by {widths[2]} and the logits Z3 are {batch} by {widths[3]}. "
         f"Between them are three layers, each a matrix product with a weight matrix of shape {widths[0]} by {widths[1]}, {widths[1]} by {widths[2]} and {widths[2]} by {widths[3]} plus a bias. "
         f"The layers have {params[0]:,}, {params[1]:,} and {params[2]:,} parameters and {macs[0]:,}, {macs[1]:,} and {macs[2]:,} multiply-adds. The totals are {params_total:,} parameters and {macs_total:,} multiply-adds.")


def bias_trap():
    text = captured("w1.out.txt")
    err = re.search(r"B = 4, D = 6: (.*)", text).group(1).strip()
    silent = re.search(r"B = 4, D = 4: Z \+ per_sample has shape \(4, 4\); row 0 = (\[.*?\]), row 3 = (\[.*?\])", text)
    assert silent.group(1) == silent.group(2) == "[0.0, 1.0, 2.0, 3.0]"
    per_sample = np.arange(4.0)
    meant = np.zeros((4, 4)) + per_sample[:, None]
    got = np.zeros((4, 4)) + per_sample[None, :]
    fig = style.new_figure(7.4, 5.2)
    style.heading(fig, "A bias of shape (B,) that works only when B equals D", "Z has 4 rows (samples) and 4 columns (units); the bias has 4 numbers")
    for k, (grid, title, sub) in enumerate(((meant, "What was meant", "row i gets i"), (got, "What NumPy did", "column j gets j"))):
        ax = fig.add_axes([0.07 + k * 0.49, 0.30, 0.40, 0.44])
        ax.set_xlim(0, 4)
        ax.set_ylim(4, 0)
        ax.axis("off")
        for i in range(4):
            for j in range(4):
                v = grid[i, j]
                ax.add_patch(Rectangle((j, i), 1, 1, facecolor=(AMBER if v else "#ffffff"), alpha=0.18 + 0.2 * v if v else 1, edgecolor=SUBTLE, linewidth=1.2))
                ax.text(j + 0.5, i + 0.5, f"{v:g}", ha="center", va="center", fontsize=13, color=INK, fontweight="bold")
        ax.set_title(title, loc="left", fontsize=13, fontweight="bold", pad=34)
        ax.text(0, -0.28, sub, fontsize=11, color=MUTED, ha="left", va="bottom")
    fig.text(0.04, 0.20, "With B = 4 and D = 6 the same line raises an error:", fontsize=11.5, color=INK)
    fig.text(0.04, 0.145, err, fontsize=11.5, color=RED, family="DejaVu Sans Mono")
    fig.text(0.04, 0.085, "With B = D = 4 it runs: every sample gets the same four numbers.", fontsize=11, color=MUTED)
    fig.text(0.04, 0.045, "For one number per sample the bias must have shape (B, 1).", fontsize=11, color=MUTED)
    save(fig, "bias-broadcast-trap.svg", "A per-sample bias of shape (B,) silently becomes a per-unit bias when B equals D",
         "Two 4 by 4 grids. The left grid, what was meant, has the value i in every cell of row i: one number per sample. The right grid, what NumPy computed, has the value j in every cell of column j, "
         "so all four rows are 0, 1, 2, 3. Below, the error NumPy raises when the batch is 4 and the layer has 6 units: operands could not be broadcast together with shapes (4,6) (4,).")


def throughput_and_latency():
    text = captured("w3b.out.txt")
    rows = re.findall(r"^\s*(\d+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*$", text, flags=re.M)
    assert [int(r[0]) for r in rows] == [1, 4, 16, 64, 256, 1024], rows
    batch = np.array([int(r[0]) for r in rows])
    per_sample = np.array([float(r[3]) for r in rows])
    gflops = np.array([float(r[2]) for r in rows])
    # Table 4 of Jouppi et al. 2017 (MLP0): (batch, 99th-percentile response ms, inferences per second)
    table4 = {"CPU": [(16, 7.2, 5482), (64, 21.3, 13194)], "GPU": [(16, 6.7, 13461), (64, 8.3, 36465)], "TPU": [(200, 7.0, 225000), (250, 10.0, 280000)]}
    fig = style.new_figure(7.4, 4.9)
    style.heading(fig, "A bigger batch costs less per sample, and takes longer to answer")
    left = fig.add_axes([0.125, 0.25, 0.35, 0.55])
    left.plot(batch, per_sample, "-o", color=INK, lw=2, ms=6)
    left.set_xscale("log", base=4)
    left.set_yscale("log")
    left.set_xticks([1, 4, 16, 64, 256, 1024])
    left.set_xticklabels(["1", "4", "16", "64", "256", "1024"], fontsize=11)
    left.set_yticks([0.15, 0.3, 0.6, 1.2, 2.1])
    left.set_yticklabels(["0.15", "0.3", "0.6", "1.2", "2.1"], fontsize=11)
    left.yaxis.set_minor_formatter(plt.NullFormatter())
    left.set_xlabel("batch size", fontsize=12)
    left.set_ylabel("ms per sample", fontsize=12)
    left.grid(True)
    left.set_axisbelow(True)
    left.set_title("One 4096 x 4096 layer, NumPy", loc="left", fontsize=12, fontweight="bold", color=INK, pad=8)
    for x, y, g in zip(batch, per_sample, gflops):
        if x in (1, 1024):
            left.annotate(f"{y:.2f} ms", (x, y), textcoords="offset points", xytext=(8, -4) if x == 1 else (6, 30), ha="left" if x == 1 else "right", fontsize=11, color=AMBER_TEXT, fontweight="bold")
    right = fig.add_axes([0.60, 0.25, 0.37, 0.55])
    colors = {"CPU": MUTED, "GPU": BLUE, "TPU": AMBER_TEXT}
    for name, pts in table4.items():
        xs = [p[1] for p in pts]
        ys = [p[2] for p in pts]
        right.plot(xs, ys, "-o", color=colors[name], lw=2, ms=6)
        right.text(xs[1] + 0.4, ys[1], f"{name} {pts[0][0]}, {pts[1][0]}", fontsize=11, color=colors[name], va="center", fontweight="bold") if name != "CPU" else right.text(xs[1] - 0.5, ys[1] * 1.15, f"{name} {pts[0][0]}, {pts[1][0]}", fontsize=11, color=colors[name], ha="right", fontweight="bold")
    right.axvline(7.0, color=RED, lw=1.4, ls="--")
    right.text(7.2, 80000, "7 ms\nlimit", color=RED, fontsize=11, fontweight="bold", va="center")
    right.set_yscale("log")
    right.set_ylim(3000, 600000)
    right.set_xlim(5, 28)
    right.set_xlabel("99th-percentile response (ms)", fontsize=12)
    right.set_ylabel("inferences per second", fontsize=12)
    right.grid(True)
    right.set_axisbelow(True)
    right.set_title("MLP0 on a CPU, GPU and TPU", loc="left", fontsize=12, fontweight="bold", color=INK, pad=8)
    fig.text(0.04, 0.115, "Left: best of repeated runs, one machine, 4 BLAS threads; your digits will differ.", fontsize=11, color=MUTED)
    fig.text(0.04, 0.07, "Right: Table 4 of Jouppi et al. 2017; two batch sizes per chip, the larger on the right.", fontsize=11, color=MUTED)
    fig.text(0.04, 0.025, "The paper: larger batches raise throughput but exceed the application's 7 ms limit.", fontsize=11, color=MUTED)
    save(fig, "batch-size-and-throughput.svg", "Time per sample against batch size, and the latency cost of a bigger batch",
         f"Left: time per sample for one 4096 by 4096 float32 layer in NumPy falls from {per_sample[0]:.2f} ms at batch 1 to {per_sample[-1]:.2f} ms at batch 1024, on a log scale. "
         "Right: for the MLP0 application in the TPU paper, a CPU at batch 16 and 64 answers in 7.2 and 21.3 ms at 5,482 and 13,194 inferences per second; a GPU at batch 16 and 64 in 6.7 and 8.3 ms at 13,461 and 36,465; "
         "a TPU at batch 200 and 250 in 7.0 and 10.0 ms at 225,000 and 280,000. A dashed line marks the 7 ms response limit.")


def memory_kept():
    text = captured("w2.out.txt")
    by_batch = [(int(b), int(v.replace(",", ""))) for b, v in re.findall(r"^batch\s+(\d+):\s+([\d,]+) bytes", text, flags=re.M)]
    params_bytes = int(re.search(r"parameters: ([\d,]+) bytes\)", text.split("batch    64")[1]).group(1).replace(",", ""))
    assert [b for b, _ in by_batch] == [64, 256, 1024], by_batch
    kinds = [(m[0], int(m[1].replace(",", ""))) for m in re.findall(r"^(\w+)\s+([\d,]+) bytes", captured("w2b.out.txt"), flags=re.M)]
    assert [k for k, _ in kinds] == ["ReLU", "LeakyReLU", "Tanh", "Sigmoid", "GELU", "SiLU"], kinds
    fig = style.new_figure(7.4, 4.9)
    style.heading(fig, "What autograd keeps for the backward pass")
    left = fig.add_axes([0.105, 0.25, 0.37, 0.55])
    xs = np.arange(3)
    left.bar(xs, [v / 1024 for _, v in by_batch], color=INK, width=0.6)
    left.axhline(params_bytes / 1024, color=RED, lw=1.6, ls="--")
    left.plot([], [], color=RED, lw=1.6, ls="--", label=f"parameters, {params_bytes / 1024:.0f} KiB")
    left.legend(loc="upper left", frameon=False, fontsize=11, borderaxespad=0.1)
    for x, (_, v) in zip(xs, by_batch):
        left.text(x, max(v, params_bytes) / 1024 + 30, f"{v / 1024:,.0f}", ha="center", fontsize=11, color=INK, fontweight="bold")
    left.set_xticks(xs)
    left.set_xticklabels([f"{b}" for b, _ in by_batch], fontsize=11)
    left.set_xlabel("batch size (ReLU network)", fontsize=12)
    left.set_ylabel("KiB kept", fontsize=12)
    left.set_ylim(0, 2150)
    left.grid(True, axis="y")
    left.set_axisbelow(True)
    left.set_title("Grows with the batch", loc="left", fontsize=12, fontweight="bold", color=INK, pad=8)
    right = fig.add_axes([0.60, 0.25, 0.37, 0.55])
    ys = np.arange(len(kinds))[::-1]
    base = kinds[0][1]
    for y, (name, v) in zip(ys, kinds):
        right.barh(y, v / 1024, color=(INK if v == base else AMBER), height=0.62)
        right.text(v / 1024 + 12, y, f"{v / 1024:.0f}", va="center", fontsize=11, color=INK, fontweight="bold")
    right.set_yticks(ys)
    right.set_yticklabels([k for k, _ in kinds], fontsize=11)
    right.set_xlim(0, 1050)
    right.set_xlabel("KiB kept at batch 256", fontsize=12)
    right.grid(True, axis="x")
    right.set_axisbelow(True)
    right.set_title("Depends on the activation", loc="left", fontsize=12, fontweight="bold", color=INK, pad=8)
    fig.text(0.04, 0.115, "Measured with saved_tensors_hooks; each storage counted once.", fontsize=11, color=MUTED)
    fig.text(0.04, 0.07, "Dark: the input and each layer's output. Amber: also every hidden Z.", fontsize=11, color=MUTED)
    fig.text(0.04, 0.025, "The loss adds the 256 labels and one scalar: 2,052 bytes, in every bar.", fontsize=11, color=MUTED)
    save(fig, "memory-kept-for-backward.svg", "Memory that autograd keeps for the backward pass, by batch size and by activation",
         "Left: bytes kept for backward by a 64-256-128-10 ReLU network at batch 64, 256 and 1024: 115, 460 and 1,840 KiB, a constant factor of four per step, against a constant 199 KiB of parameters shown as a dashed line. "
         "Right, at batch 256: ReLU, tanh and sigmoid keep 460 KiB; leaky ReLU, GELU and SiLU keep 844 KiB because they also keep every hidden pre-activation.")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    shape_chain()
    bias_trap()
    throughput_and_latency()
    memory_kept()
