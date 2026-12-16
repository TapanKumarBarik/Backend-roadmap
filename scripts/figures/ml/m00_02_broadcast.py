"""Figures of content/ml/00-python-data-stack-and-eda/02-numpy-indexing-slicing-and-broadcasting.

Needs numpy, matplotlib and scikit-learn (the 442 diabetes patients). The costs of the pairwise-distance figure are read from the captured output of the
lesson's workflow 5 (pass its path as the first argument), so the picture and the table in the text are the same run.

    python scripts/figures/ml/m00_02_broadcast.py path/to/w5_distance_cost.out.txt [shapes diabetes cost]
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import style
from matplotlib.patches import Rectangle
from sklearn.datasets import load_diabetes
from style import AMBER, AMBER_TEXT, INK, MUTED, RED, SUBTLE

OUT = style.ROOT / "content/ml/00-python-data-stack-and-eda/02-numpy-indexing-slicing-and-broadcasting/images"
style.setup()
TEAL = "#1d7f72"
BLUE = "#2b5f8a"


def grid(ax, x, y, rows, cols, colour, ghost_rows=0, ghost_cols=0, cell=0.5, label=None):
    """A rows x cols block of cells with its top-left corner at (x, y); ghost cells are the copies broadcasting pretends to make."""
    for i in range(rows + ghost_rows):
        for j in range(cols + ghost_cols):
            real = i < rows and j < cols
            ax.add_patch(Rectangle((x + j * cell, y - (i + 1) * cell), cell, cell, facecolor=colour if real else "white", edgecolor=colour,
                                   linewidth=1.3, linestyle="-" if real else (0, (3, 2)), alpha=1.0 if real else 0.9, zorder=2))
    if label:
        ax.text(x, y + 0.14, label, fontsize=12, fontweight="bold", color=INK, va="bottom")


def shapes():
    fig = style.new_figure(7.4, 6.2)
    style.heading(fig, "Shapes line up from the right", "Dashed cells are the copies broadcasting pretends to make; nothing is copied")
    ax = fig.add_axes([0.03, 0.02, 0.94, 0.86])
    ax.set_xlim(0, 15)
    ax.set_ylim(-0.4, 12.4)
    ax.axis("off")
    cell = 0.5

    def case(y, title, a_shape, b_shape, a_ghost, b_ghost, res, verdict=None):
        ax.text(0, y + 0.32, title, fontsize=12, fontweight="bold", color=INK, va="bottom")
        x = 0.1
        ar, ac = a_shape
        grid(ax, x, y, ar, ac, BLUE, a_ghost[0], a_ghost[1], cell)
        x += (ac + a_ghost[1]) * cell + 0.45
        ax.text(x, y - 0.5 * cell * max(ar, 2) * 0.55, "+", fontsize=16, color=MUTED, ha="center", va="center")
        x += 0.5
        br, bc = b_shape
        grid(ax, x, y, br, bc, TEAL, b_ghost[0], b_ghost[1], cell)
        x += (bc + b_ghost[1]) * cell + 0.45
        ax.text(x, y - 0.5 * cell * max(ar, 2) * 0.55, "=", fontsize=16, color=MUTED, ha="center", va="center")
        x += 0.5
        if res:
            grid(ax, x, y, res[0], res[1], AMBER, 0, 0, cell)
        else:
            ax.text(x, y - 1.0, verdict, fontsize=12, fontweight="bold", color=RED, va="top")

    case(11.2, "(3, 1) + (1, 4): a column and a row", (3, 1), (1, 4), (0, 3), (2, 0), (3, 4))
    case(7.4, "(4, 3) + (3,): a per-feature value on every row", (4, 3), (1, 3), (0, 0), (3, 0), (4, 3))
    case(3.2, "(4, 3) + (4,): a per-row value, the wrong way round", (4, 3), (1, 4), (0, 0), (0, 0), None, "3 vs 4:\nneither is 1,\nso it fails")
    style.save(fig, OUT / "broadcast-shapes.svg", "Three broadcasting cases drawn as grids",
               "Three additions drawn with grids. A (3, 1) column plus a (1, 4) row stretch to a (3, 4) result. A (4, 3) array plus a (3,) vector gives a (4, 3) result, the vector "
               "stretched down the rows. A (4, 3) array plus a (4,) vector fails, because the trailing sizes 3 and 4 are different and neither is 1.")


def diabetes():
    data = load_diabetes(scaled=False)
    X, names = data.data, list(data.feature_names)
    sd = X.std(axis=0)
    bmi = X[:, names.index("bmi")]
    fig = style.new_figure(7.4, 4.6)
    style.heading(fig, "Columns in their own units, and a mask on one of them", "442 diabetes patients")
    ax = fig.add_axes([0.1, 0.17, 0.36, 0.63])
    y = np.arange(len(names))
    ax.barh(y, sd, color=BLUE, height=0.62, zorder=3)
    ax.axvline(1.0, color=RED, linewidth=1.6, linestyle=(0, (4, 3)), zorder=4)
    ax.set_xscale("log")
    ax.set_yticks(y)
    ax.set_yticklabels(names)
    ax.invert_yaxis()
    ax.set_xlim(0.2, 120)
    ax.set_xticks([0.3, 1, 10, 100])
    ax.set_xticklabels(["0.3", "1", "10", "100"])
    ax.set_xlabel("spread (std), raw units")
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    ax.set_ylim(9.6, -1.2)
    ax.text(1.12, -0.7, "after (X - mean) / std", color=RED, fontsize=11.5, va="center")
    ax2 = fig.add_axes([0.58, 0.17, 0.38, 0.63])
    edges = np.arange(18, 46, 1.0)
    counts, _ = np.histogram(bmi, bins=edges)
    centres = edges[:-1] + 0.5
    ax2.bar(centres, counts, width=0.9, color=[AMBER if c >= 30 else "#b8c3cf" for c in centres], zorder=3)
    ax2.axvline(30, color=RED, linewidth=1.6, zorder=4)
    ax2.set_xlabel("bmi")
    ax2.set_ylabel("patients")
    ax2.grid(True, axis="y")
    ax2.set_axisbelow(True)
    ax2.text(30.4, counts.max() * 0.93, f"bmi >= 30:\n{int((bmi >= 30).sum())} of {len(bmi)}", color=AMBER_TEXT, fontsize=12, fontweight="bold", va="top")
    style.save(fig, OUT / "diabetes-columns-and-mask.svg", "Column spreads and a boolean mask on the diabetes data",
               "Left, the standard deviation of each of the ten diabetes columns on a log scale, from about 0.5 for sex and s5 to about 35 for s1; after subtracting the mean and dividing "
               "by the standard deviation every column has spread 1. Right, a histogram of body mass index with the 99 of 442 patients at 30 or above, the ones a mask selects, in amber.")


def cost(path):
    rows = []
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        m = re.match(r"\s*(\d+)\s+([\d.]+) MiB\s+([\d.]+) MiB\s+(?:([\d.]+) ms|not run)\s+([\d.]+) ms", line)
        if m:
            rows.append((int(m[1]), float(m[2]), float(m[3]), float(m[4]) if m[4] else None, float(m[5])))
    n = [r[0] for r in rows]
    fig = style.new_figure(7.4, 4.6)
    style.heading(fig, "Broadcasting every pair costs d times the memory", "All distances between n points with 10 features, float64")
    ax = fig.add_axes([0.11, 0.17, 0.36, 0.63])
    ax.plot(n, [r[1] for r in rows], color=RED, marker="o", markersize=7, linewidth=2.4, zorder=4)
    ax.plot(n, [r[2] for r in rows], color=TEAL, marker="o", markersize=7, linewidth=2.4, zorder=4)
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_xticks([250, 1000, 4000])
    ax.set_xticklabels(["250", "1,000", "4,000"])
    ax.minorticks_off()
    ax.set_xlabel("n points")
    ax.set_ylabel("memory (MiB)")
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.text(n[0] * 1.15, rows[-1][1] * 0.55, "n x n x d\nbroadcast", color=RED, fontsize=11.5, va="top")
    ax.text(n[-1] * 0.95, rows[-1][2] * 0.35, "n x n", color=TEAL, fontsize=11.5, ha="right", va="top")
    ax2 = fig.add_axes([0.6, 0.17, 0.36, 0.63])
    both = [(r[0], r[3]) for r in rows if r[3] is not None]
    ax2.plot([b[0] for b in both], [b[1] for b in both], color=RED, marker="o", markersize=7, linewidth=2.4, zorder=4)
    ax2.plot(n, [r[4] for r in rows], color=TEAL, marker="o", markersize=7, linewidth=2.4, zorder=4)
    ax2.set_xscale("log")
    ax2.set_yscale("log")
    ax2.set_xticks([250, 1000, 4000])
    ax2.set_xticklabels(["250", "1,000", "4,000"])
    ax2.minorticks_off()
    ax2.set_xlabel("n points")
    ax2.set_ylabel("time (ms)")
    ax2.grid(True)
    ax2.set_axisbelow(True)
    ax2.text(n[0] * 1.1, 330, "broadcast (not run\nat 4,000)", color=RED, fontsize=11.5, ha="left", va="top")
    ax2.text(n[-1], 7.0, "matrix product", color=TEAL, fontsize=11.5, ha="right", va="top")
    style.save(fig, OUT / "pairwise-distance-cost.svg", "Memory and time of two ways to compute all pairwise distances",
               "On log scales, the memory and the time of computing all distances between n points with 10 features, by broadcasting a difference, which builds an n by n by d "
               "array, and by the matrix-product identity, which builds an n by n array. At 2,000 points the broadcast intermediate is 305 MiB against 30.5 MiB, and it takes "
               "about five times as long.")


if __name__ == "__main__":
    args = sys.argv[1:]
    w5 = Path(args[0]) if args and args[0].endswith(".txt") else Path(__file__).with_name("w5_distance_cost.out.txt")
    which = [a for a in args if not a.endswith(".txt")] or ["shapes", "diabetes", "cost"]
    if "shapes" in which:
        shapes()
    if "diabetes" in which:
        diabetes()
    if "cost" in which:
        cost(w5)
