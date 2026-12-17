"""Figures of content/ml/02-math-for-machine-learning/00-vectors-matrices-and-linear-transformations.

Needs numpy, matplotlib and scikit-learn. The numbers written on the pictures are read from the captured output of the lesson's programs, so the picture
and the text are the same run:

    python scripts/figures/ml/m02_00_matrices.py p1_ladder.out.txt p2_numpy.out.txt
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch
from sklearn.datasets import load_iris
from style import AMBER, AMBER_TEXT, INK, MUTED, RED

OUT = style.ROOT / "content/ml/02-math-for-machine-learning/00-vectors-matrices-and-linear-transformations/images"
style.setup()
BLUE = "#2b5f8a"
GREEN = "#3b7d4f"
GREY = "#b8c3cf"
SPECIES = ["setosa", "versicolor", "virginica"]
COLORS = [GREEN, AMBER, BLUE]


def need(text, pattern):
    m = re.search(pattern, text)
    if not m:
        raise SystemExit(f"not found in the captured output: {pattern}")
    return m.groups()


def iris_petals():
    iris = load_iris()
    return iris.data[:, 2:4], iris.target


def mapped(p1):
    text = Path(p1).read_text(encoding="utf-8")
    means = {name: [float(v) for v in need(text, rf"{name}\s+mean size ([\d.]+), mean difference ([\d.]+)")] for name in SPECIES}
    X, t = iris_petals()
    Y = np.column_stack([X[:, 0] + X[:, 1], X[:, 0] - X[:, 1]])
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "One matrix, 150 irises", "M sends (length, width) to (length + width, length - width)")
    axes = [fig.add_axes([0.095, 0.26, 0.38, 0.52]), fig.add_axes([0.6, 0.26, 0.38, 0.52])]
    for ax, data, xl, yl in ((axes[0], X, "petal length (cm)", "petal width (cm)"), (axes[1], Y, "size: length + width (cm)", "difference: length - width (cm)")):
        for k, name in enumerate(SPECIES):
            ax.scatter(data[t == k, 0], data[t == k, 1], s=16, color=COLORS[k], alpha=0.85, label=name, zorder=3, linewidths=0)
        ax.set_xlabel(xl)
        ax.set_ylabel(yl)
        ax.grid(True)
        ax.set_axisbelow(True)
    axes[0].legend(loc="upper left", frameon=False, fontsize=12, handletextpad=0.2)
    for k, name in enumerate(SPECIES):
        s, d = means[name]
        axes[1].scatter([s], [d], s=110, color="none", edgecolor=INK, linewidth=1.8, zorder=4)
    fig.text(0.04, 0.105, "Rings: the species means in the new coordinates (size, difference), from the program:", fontsize=11, color=MUTED)
    fig.text(0.04, 0.055, ", ".join(f"{n} ({means[n][0]:.2f}, {means[n][1]:.2f})" for n in SPECIES), fontsize=11, color=MUTED)
    style.save(fig, OUT / "iris-petals-mapped.svg", "150 irises before and after one matrix",
               "Two scatter plots of the 150 iris petals. Left: petal length against petal width in cm for setosa, versicolor and virginica. Right: the same flowers after the matrix with rows (1, 1) and (1, -1), size against difference. Mean positions of the species are ringed: "
               + "; ".join(f"{n} {means[n][0]:.2f} and {means[n][1]:.2f}" for n in SPECIES) + ".")


def box(ax, x, y, w, h, text, fc="#ffffff", ec=INK, size=12, bold=False):
    ax.add_patch(FancyBboxPatch((x - w / 2, y - h / 2), w, h, boxstyle="round,pad=0.01,rounding_size=0.02", facecolor=fc, edgecolor=ec, linewidth=1.5))
    ax.text(x, y, text, ha="center", va="center", fontsize=size, color=INK, fontweight="bold" if bold else "normal")


def order(p1):
    text = Path(p1).read_text(encoding="utf-8")
    cx, mcx = need(text, r"C x = (\([\d., ]+\))\s+M \(C x\) = (\([\d., ]+\))")
    mx, cmx = need(text, r"M x = (\([\d., ]+\))\s+C \(M x\) = (\([\d., ]+\))")
    fig = style.new_figure(7.4, 4.4)
    style.heading(fig, "Order matters", "The first versicolor, (4.7, 1.4), through the same two matrices")
    ax = fig.add_axes([0, 0.2, 1, 0.6])
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")
    for y, first, a, second, b, label, color in ((0.74, "C", cx, "M", mcx, "M @ C: C first", GREEN), (0.26, "M", mx, "C", cmx, "C @ M: M first", RED)):
        box(ax, 0.13, y, 0.16, 0.22, "(4.7, 1.4)")
        box(ax, 0.43, y, 0.2, 0.2, a)
        box(ax, 0.8, y, 0.22, 0.2, b, ec=color, bold=True)
        for x0, x1, name in ((0.22, 0.33, first), (0.53, 0.69, second)):
            ax.add_patch(FancyArrowPatch((x0, y), (x1, y), arrowstyle="-|>", mutation_scale=16, color=MUTED, linewidth=1.6))
            ax.text((x0 + x1) / 2, y + 0.075, name, ha="center", fontsize=13, fontweight="bold", color=INK)
        ax.text(0.8, y - 0.2, label, ha="center", fontsize=12, color=color)
    fig.text(0.04, 0.105, "C changes the length from cm to mm; M forms size and difference.", fontsize=11, color=MUTED)
    fig.text(0.04, 0.055, "The two products are different matrices.", fontsize=11, color=MUTED)
    style.save(fig, OUT / "composition-order.svg", "The same two matrices in two orders",
               f"The first versicolor (4.7, 1.4) goes through C (cm to mm on the length) and then M: {cx} then {mcx}. Through M and then C it gives {mx} then {cmx}. The results differ, so matrix products are not commutative.")


def projection(p2):
    text = Path(p2).read_text(encoding="utf-8")
    seen, lost = [float(v) for v in need(text, r"seen along \(1, 1\): ([\d.]+); lost: ([\d.]+)")]
    X, t = iris_petals()
    Xc = X - X.mean(axis=0)
    u = np.array([1.0, 1.0]) / np.sqrt(2)
    along = Xc @ u
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "A projection keeps one direction", "Petal measurements, centred, seen only along (1, 1)")
    ax = fig.add_axes([0.1, 0.17, 0.62, 0.6])
    ax.scatter(Xc[:, 0], Xc[:, 1], s=14, color=GREY, zorder=3, linewidths=0, label="flowers")
    P = np.outer(along, u)
    ax.scatter(P[:, 0], P[:, 1], s=12, color=AMBER, zorder=4, linewidths=0, label="what P keeps")
    for a, b in zip(Xc[::6], P[::6]):
        ax.plot([a[0], b[0]], [a[1], b[1]], color=RED, linewidth=0.8, alpha=0.6, zorder=2)
    ax.set_xlabel("petal length minus its mean (cm)")
    ax.set_ylabel("petal width minus its mean (cm)")
    ax.set_aspect("equal")
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.legend(loc="upper left", frameon=False, fontsize=12, handletextpad=0.2)
    ax2 = fig.add_axes([0.8, 0.17, 0.15, 0.62])
    ax2.bar([0], [seen], color=AMBER, zorder=3)
    ax2.bar([0], [lost], bottom=[seen], color=GREY, zorder=3)
    ax2.set_xticks([])
    ax2.set_ylim(0, 1)
    ax2.set_ylabel("share of squared spread")
    ax2.text(0, seen / 2, f"kept\n{seen:.2f}", ha="center", va="center", fontsize=12, color=INK)
    ax2.text(0, seen + lost / 2, f"lost {lost:.2f}", ha="center", va="center", fontsize=12, color=INK)
    style.save(fig, OUT / "projection-loses.svg", "What a projection onto one direction keeps",
               f"Scatter of the 150 centred iris petals, with each flower's projection onto the direction (1, 1) in amber and red segments for what is dropped. A bar shows the share of squared spread kept ({seen:.4f}) and lost ({lost:.4f}).")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    mapped(sys.argv[1])
    order(sys.argv[1])
    projection(sys.argv[2])
