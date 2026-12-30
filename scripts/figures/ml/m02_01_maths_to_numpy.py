"""Figures of content/ml/02-math-for-machine-learning/01-from-maths-to-numpy-matrix-shapes-and-translation.

Needs numpy and matplotlib. The multiply-add counts drawn in the last figure are computed here and checked against the captured output of multiplication_order.py
(pass its path as the first argument), so the picture and the text are the same run.

    python scripts/figures/ml/m02_01_maths_to_numpy.py multiplication_order.out.txt
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch, Rectangle
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, RULE, SUBTLE, TINT

OUT = style.ROOT / "content/ml/02-math-for-machine-learning/01-from-maths-to-numpy-matrix-shapes-and-translation/images"
style.setup()
import matplotlib.pyplot as plt

BLUE = "#2b5f8a"
GREY = "#b8c3cf"


def canvas(fig, rect):
    ax = fig.add_axes(rect)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis("off")
    return ax


def box(ax, x, y, w, h, text, fill=PAPER, edge=SUBTLE, size=12, color=INK, weight="normal"):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0,rounding_size=1.6", facecolor=fill, edgecolor=edge, linewidth=1.4, zorder=3))
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", fontsize=size, color=color, fontweight=weight, zorder=4, linespacing=1.3)


def arrow(ax, x0, y0, x1, y1, color=MUTED):
    ax.add_patch(FancyArrowPatch((x0, y0), (x1, y1), arrowstyle="-|>", mutation_scale=14, linewidth=1.6, color=color, zorder=2, shrinkA=0, shrinkB=0))


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_rule():
    """(n, d) @ (d, k) = (n, k): the inner number must match and disappears; the outer numbers stay."""
    fig = style.new_figure(7.0, 4.4)
    style.heading(fig, "The shape rule for a matrix product")
    ax = canvas(fig, [0.03, 0.03, 0.94, 0.80])
    ax.set_ylim(0, 66)

    def grid(x0, y0, rows, cols, cell, fill, edge):
        for r in range(rows):
            for c in range(cols):
                ax.add_patch(Rectangle((x0 + c * cell, y0 + (rows - 1 - r) * cell), cell - 0.6, cell - 0.6, facecolor=fill, edgecolor="none", zorder=3))

    cell = 5.4
    # A (4 x 3), B (3 x 2), C (4 x 2)
    ax_, ay = 5, 28
    grid(ax_, ay, 4, 3, cell, GREY, SUBTLE)
    bx = 42
    grid(bx, ay + (4 - 3) * cell, 3, 2, cell, GREY, SUBTLE)
    cx = 72
    grid(cx, ay, 4, 2, cell, AMBER, AMBER)
    ax.text(ax_ + 3 * cell / 2, ay + 4 * cell + 4, "A: (4, 3)", ha="center", fontsize=13, color=INK, fontweight="bold")
    ax.text(bx + 2 * cell / 2, ay + 4 * cell + 4, "B: (3, 2)", ha="center", fontsize=13, color=INK, fontweight="bold")
    ax.text(cx + 2 * cell / 2, ay + 4 * cell + 4, "C: (4, 2)", ha="center", fontsize=13, color=INK, fontweight="bold")
    ax.text(ax_ + 3 * cell + 5.0, ay + 2 * cell, "@", ha="center", va="center", fontsize=22, color=MUTED)
    ax.text(bx + 2 * cell + 7.0, ay + 2 * cell, "=", ha="center", va="center", fontsize=22, color=MUTED)
    # The inner number: the width of A and the height of B, in blue brackets.
    ax.plot([ax_, ax_ + 3 * cell - 0.6], [ay - 3, ay - 3], color=BLUE, linewidth=3, solid_capstyle="butt")
    ax.text(ax_ + 3 * cell / 2, ay - 8, "3 columns", ha="center", fontsize=13, color=BLUE, fontweight="bold")
    ax.plot([bx - 3, bx - 3], [ay + cell, ay + 4 * cell - 0.6], color=BLUE, linewidth=3, solid_capstyle="butt")
    ax.text(bx - 5, ay + 2.5 * cell, "3\nrows", ha="right", va="center", fontsize=13, color=BLUE, fontweight="bold", linespacing=1.2)
    ax.text(50, 12, "3 = 3: they match, and both disappear.", ha="center", fontsize=13, color=BLUE)
    ax.text(50, 4, "The 4 rows of A and the 2 columns of B are left.", ha="center", fontsize=13, color=MUTED)
    style.save(fig, OUT / "matrix-product-shape-rule.svg", "A matrix of shape (4, 3) times one of shape (3, 2) gives a matrix of shape (4, 2)",
               "Three blocks of squares. The first block, A, has 4 rows and 3 columns. The second, B, has 3 rows and 2 columns. The third, C, in amber, has 4 rows and 2 columns. "
               "A blue line under A marks its 3 columns and a blue line beside B marks its 3 rows: these inner numbers must match and they disappear. The 4 rows of A and 2 columns of B give the shape of C.")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_broadcast():
    """Two broadcasts: (4, 3) minus (3,) is the useful one; (4,) minus (4, 1) is the surprise (4, 4)."""
    fig = style.new_figure(7.0, 7.4)
    style.heading(fig, "Broadcasting: compare the shapes from the right", "Each pair of sizes must be equal, or one of them must be 1 or missing.")
    ax = canvas(fig, [0.03, 0.02, 0.94, 0.84])
    ax.set_ylim(0, 100)
    cell = 4.6

    def grid(x0, y0, rows, cols, fill, label=None, alpha=1.0):
        for r in range(rows):
            for c in range(cols):
                ax.add_patch(Rectangle((x0 + c * cell, y0 + (rows - 1 - r) * cell), cell - 0.6, cell - 0.6, facecolor=fill, edgecolor="none", zorder=3, alpha=alpha))

    # Panel 1: X (4, 3) - mu (3,): the row of means is repeated down the table.
    ax.text(0, 98, "1. Centre the columns: (4, 3) minus (3,)", fontsize=13, fontweight="bold", color=BLUE, va="top")
    top = 66
    grid(2, top, 4, 3, GREY)
    ax.text(2 + 1.5 * cell, top + 4 * cell + 3, "X: (4, 3)", ha="center", fontsize=12.5, color=INK)
    ax.text(2 + 3 * cell + 5, top + 2 * cell, "-", ha="center", va="center", fontsize=22, color=MUTED)
    grid(38, top + 3 * cell, 1, 3, AMBER)
    ax.text(38 + 1.5 * cell, top + 4 * cell + 3, "mu: (3,)", ha="center", fontsize=12.5, color=INK)
    for k in range(1, 4):
        grid(38, top + (3 - k) * cell, 1, 3, AMBER, alpha=0.28)
    ax.text(38 + 3 * cell + 4, top + 2 * cell, "the row is\nreused for\nevery row", fontsize=12.5, color=MUTED, va="center", linespacing=1.25)
    ax.text(2, top - 7, "works: 3 and 3 match, the missing size is 1. The answer is (4, 3).", fontsize=12.5, color=BLUE)

    # Panel 2: a (4,) - b (4, 1): both are stretched into (4, 4).
    ax.text(0, 46, "2. The surprise: (4,) minus (4, 1)", fontsize=13, fontweight="bold", color=RED, va="top")
    top2 = 14
    grid(2, top2 + 3 * cell, 1, 4, AMBER)
    ax.text(2 + 2 * cell, top2 + 4 * cell + 3, "a: (4,)", ha="center", fontsize=12.5, color=INK)
    ax.text(2 + 4 * cell + 4, top2 + 3.5 * cell, "-", ha="center", va="center", fontsize=22, color=MUTED)
    grid(36, top2, 4, 1, BLUE)
    ax.text(36 + 0.5 * cell, top2 + 4 * cell + 3, "b: (4, 1)", ha="center", fontsize=12.5, color=INK)
    ax.text(36 + cell + 3, top2 + 2 * cell, "=", ha="center", va="center", fontsize=22, color=MUTED)
    grid(58, top2, 4, 4, RED, alpha=0.75)
    ax.text(58 + 2 * cell, top2 + 4 * cell + 3, "(4, 4)", ha="center", fontsize=12.5, color=INK)
    ax.text(2, top2 - 7, "no error: 16 numbers where you may have wanted 4.", fontsize=12.5, color=RED)
    style.save(fig, OUT / "broadcasting-two-cases.svg", "Two broadcasts: (4, 3) minus (3,) works as intended, while (4,) minus (4, 1) silently gives (4, 4)",
               "Two panels. In the first, a table X of 4 rows and 3 columns has a row of 3 column means subtracted; the row of means is reused for every row and the answer has shape (4, 3). "
               "In the second, a row of 4 numbers minus a column of 4 numbers gives a 4 by 4 table of 16 numbers with no error, a common silent bug.")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_shapes_beside_symbols():
    """The method on the normal equation: a shape next to every symbol, and the check on each product."""
    fig = style.new_figure(7.0, 5.8)
    style.heading(fig, "The method: a shape beside every symbol", "w = (X^T X)^-1 X^T y, solved as two products and one solve.")
    ax = canvas(fig, [0.03, 0.03, 0.94, 0.84])
    rows = [(72, ("X^T", "(d, n)"), ("X", "(n, d)"), ("X^T X", "(d, d)"), "d, n and n, d: the n matches"),
            (44, ("X^T", "(d, n)"), ("y", "(n,)"), ("X^T y", "(d,)"), "d, n and n: the n matches"),
            (16, ("X^T X", "(d, d)"), ("X^T y", "(d,)"), ("w", "(d,)"), "solve(A, b): A is d by d, b has d entries")]
    for y0, a, b, c, note in rows:
        box(ax, 2, y0, 24, 15, f"{a[0]}\n{a[1]}", fill=PAPER, edge=SUBTLE, size=13)
        box(ax, 34, y0, 24, 15, f"{b[0]}\n{b[1]}", fill=PAPER, edge=SUBTLE, size=13)
        box(ax, 70, y0, 28, 15, f"{c[0]}\n{c[1]}", fill=TINT, edge=AMBER, size=13, weight="bold")
        ax.text(30, y0 + 7.5, "@" if y0 != 16 else ",", ha="center", va="center", fontsize=18, color=MUTED)
        arrow(ax, 59, y0 + 7.5, 69, y0 + 7.5, MUTED)
        ax.text(2, y0 - 4.2, note, fontsize=12.5, color=MUTED, va="center")
    style.save(fig, OUT / "shapes-beside-every-symbol.svg", "The normal equation with a shape written beside every symbol and a check on each product",
               "Three rows of boxes. Row one: X transposed with shape (d, n) times X with shape (n, d) gives X transposed X with shape (d, d), because the n matches. "
               "Row two: X transposed (d, n) times y (n,) gives a vector of shape (d,). Row three: solving with the (d, d) matrix and the (d,) vector gives w with shape (d,).")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_order_cost(captured):
    n = 1000
    left, right = n * n * n + n * n, 2 * n * n
    text = Path(captured).read_text(encoding="utf-8")
    assert f"(A @ B) @ v : {left:,} multiply-adds" in text and f"A @ (B @ v) : {right:,} multiply-adds" in text, "the figure no longer matches multiplication_order.out.txt"
    fig = style.new_figure(7.0, 4.8)
    style.heading(fig, "The order of a product changes its cost", "A and B are 1,000 x 1,000, v has 1,000 entries; the answer is the same.")
    ax = fig.add_axes([0.06, 0.08, 0.88, 0.70])
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 40)
    ax.axis("off")
    # a log scale from 1e6 to 1e9, drawn by hand so that both labels stay inside the card
    lo, hi = 6.0, 9.2
    pos = lambda v: 4 + (np.log10(v) - lo) / (hi - lo) * 70
    for y, label, value, color in [(24, "(A @ B) @ v", left, RED), (6, "A @ (B @ v)", right, BLUE)]:
        ax.add_patch(Rectangle((4, y), pos(value) - 4, 8, facecolor=color, edgecolor="none", zorder=3))
        ax.text(4, y + 11, label, fontsize=13, fontweight="bold", color=INK, va="center")
        ax.text(pos(value) + 1.5, y + 4, f"{value:,}", fontsize=12.5, color=color, va="center", fontweight="bold")
    ax.text(4, -1.5, "multiply-adds, on a log scale", fontsize=12, color=MUTED, va="center")
    style.save(fig, OUT / "multiplication-order-cost.svg", "Multiply-add counts for (A @ B) @ v and A @ (B @ v) with 1,000 by 1,000 matrices",
               "Two horizontal bars on a log scale. Computing (A @ B) @ v takes 1,001,000,000 multiply-adds (red, the long bar). Computing A @ (B @ v) takes 2,000,000 (blue, 500 times shorter). "
               "Both orders give the same answer.")


if __name__ == "__main__":
    captured = sys.argv[1] if len(sys.argv) > 1 else "multiplication_order.out.txt"
    figure_rule()
    figure_broadcast()
    figure_shapes_beside_symbols()
    figure_order_cost(captured)
