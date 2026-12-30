"""Figures of content/ml/02-math-for-machine-learning/00-before-you-start-notation-sums-logs-and-exponentials.

Needs numpy and matplotlib. The numbers drawn are computed here from the same formulas as the lesson's programs; where the lesson quotes a captured number (the point
where a product of halves becomes 0.0) the script checks it against the captured output of loglik.py, passed as the first argument.

    python scripts/figures/ml/m02_00_notation_sums_logs.py loglik.out.txt
"""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, RULE, SUBTLE, TINT

OUT = style.ROOT / "content/ml/02-math-for-machine-learning/00-before-you-start-notation-sums-logs-and-exponentials/images"
style.setup()
import matplotlib.pyplot as plt

plt.rcParams["mathtext.fontset"] = "dejavusans"
BLUE = "#2b5f8a"


def canvas(fig, rect):
    ax = fig.add_axes(rect)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis("off")
    return ax


def arrow(ax, x0, y0, x1, y1, color=MUTED):
    ax.add_patch(FancyArrowPatch((x0, y0), (x1, y1), arrowstyle="-|>", mutation_scale=14, linewidth=1.6, color=color, zorder=2, shrinkA=0, shrinkB=0))


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_sum_anatomy():
    """The sum sign, part by part, and the loop it stands for."""
    fig = style.new_figure(7.0, 6.2)
    style.heading(fig, "The sum sign is a for loop", "Every part of the symbol has a place in the loop.")
    ax = canvas(fig, [0.04, 0.03, 0.92, 0.84])
    # The symbol, drawn large in the middle of the upper half.
    ax.text(30, 66, r"$\sum_{i=1}^{n}\; x_i$", fontsize=44, color=INK, ha="center", va="center")
    # Callouts, one per part, with arrows into the symbol. The symbol's pieces sit at about: top n (x 33, y 83), bottom i=1 (x 30, y 50), body x_i (x 50, y 66).
    ax.text(58, 88, "stop: the last i", fontsize=13, color=MUTED, va="center")
    arrow(ax, 57, 88, 38, 82, MUTED)
    ax.text(66, 68, "added each time\n(the body)", fontsize=13, color=MUTED, va="center", linespacing=1.3)
    arrow(ax, 65, 68, 56, 66, MUTED)
    ax.text(58, 47, "start: the first i", fontsize=13, color=MUTED, va="center")
    arrow(ax, 57, 47, 38, 53, MUTED)
    ax.text(50, 33, "is the same as", fontsize=13, color=MUTED, ha="center", va="center", fontweight="bold")
    # The loop, in a code panel.
    ax.add_patch(FancyBboxPatch((4, 2), 92, 26, boxstyle="round,pad=0,rounding_size=1.6", facecolor=INK, edgecolor=INK, zorder=3))
    code = ["total = 0", "for i in range(1, n + 1):   # i = 1 ... n", "    total += x[i - 1]   # x_i; Python counts from 0"]
    for k, line in enumerate(code):
        ax.text(8, 22 - k * 7.4, line, fontsize=12, family="DejaVu Sans Mono", color="#e7eaee", va="center", zorder=4)
    ax.text(8, 22 - 3 * 7.4 + 1, "", fontsize=1)
    style.save(fig, OUT / "sum-sign-is-a-loop.svg", "The sum sign, part by part, next to the for loop it stands for",
               "The symbol for the sum of x_i with i from 1 to n. Three arrows point at its parts: the top is where i stops, the bottom is where i starts, and x_i on the right is what is added each time. "
               "Below it the same sum is written as a Python for loop that starts a total at 0 and adds x[i - 1] for i from 1 to n.")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_exp_and_ln():
    """exp and ln are mirror images across the line y = x."""
    fig = style.new_figure(7.0, 6.6)
    style.heading(fig, "exp and log undo each other", "The two curves are mirror images across the dashed line y = x.")
    ax = fig.add_axes([0.11, 0.09, 0.84, 0.76])
    xs = np.linspace(-3, 3.2, 400)
    ax.plot(xs, np.exp(xs), color=AMBER_TEXT, linewidth=2.6, label=r"$e^{x}$")
    xl = np.linspace(0.03, 6.5, 600)
    ax.plot(xl, np.log(xl), color=BLUE, linewidth=2.6, label=r"$\ln x$")
    ax.plot([-3, 6.5], [-3, 6.5], color=SUBTLE, linewidth=1.4, linestyle=(0, (5, 4)))
    ax.set_xlim(-3, 6.5)
    ax.set_ylim(-3, 6.5)
    ax.set_aspect("equal")
    ax.axhline(0, color=RULE, linewidth=1.0)
    ax.axvline(0, color=RULE, linewidth=1.0)
    ax.grid(True)
    ax.set_axisbelow(True)
    for (px, py, text, dx, dy, color) in [(0, 1, r"$e^{0}=1$", -1.55, 0.45, AMBER_TEXT), (1, math.e, r"$e^{1}=2.718$", -2.35, 0.25, AMBER_TEXT),
                                           (1, 0, r"$\ln 1=0$", 0.3, -0.75, BLUE), (math.e, 1, r"$\ln e=1$", 0.25, -0.75, BLUE)]:
        ax.plot([px], [py], "o", color=color, markersize=7, zorder=5)
        ax.text(px + dx, py + dy, text, fontsize=12, color=color)
    ax.legend(loc="lower right", frameon=False, fontsize=13)
    ax.set_xlabel("x")
    ax.set_ylabel("y")
    style.save(fig, OUT / "exp-and-log-are-mirror-images.svg", "The curves of e to the x and of the natural logarithm, mirror images across y = x",
               "A chart with two curves and a dashed diagonal. The amber curve e to the x passes through the point (0, 1) and (1, 2.718) and rises steeply. The blue curve, the natural logarithm of x, "
               "passes through (1, 0) and (2.718, 1) and rises slowly. Each curve is the other reflected across the dashed line y = x, which is what it means to say that exp and log undo each other.")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_log_ruler():
    """Lengths of logs add when the numbers multiply: 2 x 3 = 6."""
    a, b = math.log(2), math.log(3)
    c = math.log(6)
    assert abs(a + b - c) < 1e-12
    fig = style.new_figure(7.0, 5.2)
    style.heading(fig, "Log turns multiplying into adding", "Each bar is as long as the natural log of its number.")
    ax = fig.add_axes([0.06, 0.04, 0.88, 0.80])
    ax.set_xlim(0, 2.0)
    ax.set_ylim(-0.45, 3.6)
    ax.axis("off")
    scale = 1.0
    rows = [(2.55, [(a, BLUE, r"$\ln 2 = 0.693$")], "the number 2"),
            (1.55, [(b, AMBER, r"$\ln 3 = 1.099$")], "the number 3"),
            (0.55, [(a, BLUE, r"$\ln 2$"), (b, AMBER, r"$\ln 3$")], "the number 6 = 2 x 3")]
    for y, parts, label in rows:
        ax.text(0, y + 0.72, label, fontsize=13, color=MUTED, va="center")
        x = 0.0
        for length, color, text in parts:
            ax.add_patch(FancyBboxPatch((x, y), length * scale - 0.02, 0.5, boxstyle="round,pad=0,rounding_size=0.04", facecolor=color, edgecolor="none", zorder=3))
            ax.text(x + length / 2, y + 0.25, text, fontsize=13, color=PAPER if color == BLUE else INK, ha="center", va="center", zorder=4)
            x += length
        if len(parts) == 2:
            ax.plot([0, c], [y - 0.12, y - 0.12], color=INK, linewidth=2.0, solid_capstyle="butt")
            ax.text(0, y - 0.38, r"$\ln 6 = 1.792 = 0.693 + 1.099$", fontsize=13, color=INK, va="center")
    style.save(fig, OUT / "log-turns-product-into-sum.svg", "Bars whose lengths are logarithms: ln 2 plus ln 3 equals ln 6",
               "Three horizontal bars. The first has the length of the natural log of 2, 0.693. The second has the length of the natural log of 3, 1.099. The third is the first two placed end to end and "
               "has the length of the natural log of 6, 1.792. Because 2 times 3 is 6, multiplying the numbers adds the lengths of their logs.")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_underflow(captured):
    """A product of fair-coin probabilities hits the floor of the float; the sum of their logs just keeps going."""
    text = Path(captured).read_text(encoding="utf-8")
    ns, product, last_nonzero = [], 1.0, 0
    for n in range(1, 1301):
        product *= 0.5
        if product > 0.0:
            last_nonzero = n
    assert f" 1074   4.94066e-324" in text and "1100   0 " in text, "the figure no longer matches loglik.out.txt"
    assert last_nonzero == 1074
    n_all = np.arange(0, 1301)
    log10_true = n_all * math.log10(0.5)
    fig = style.new_figure(7.0, 6.0)
    style.heading(fig, "A product of probabilities runs out of floats", "Fair-coin flips: the probability of the whole run is 0.5 to the power n.")
    ax = fig.add_axes([0.13, 0.11, 0.82, 0.72])
    ax.plot(n_all, n_all * math.log(0.5), color=BLUE, linewidth=2.6, label="sum of the logs: -0.693 n")
    ax.set_xlim(0, 1300)
    ax.set_ylim(-950, 20)
    ax.set_xlabel("number of flips n")
    ax.set_ylabel("natural log of the probability")
    ax.grid(True)
    ax.set_axisbelow(True)
    floor = math.log(5e-324)
    ax.axhline(floor, color=RED, linewidth=1.6, linestyle=(0, (5, 4)))
    ax.text(30, floor + 18, "smallest positive float, about 4.9e-324", fontsize=12, color=RED, va="bottom")
    ax.plot([1074], [1074 * math.log(0.5)], "o", color=RED, markersize=8, zorder=5)
    ax.annotate("the plain product is 0.0\nfrom n = 1075 on", xy=(1074, 1074 * math.log(0.5)), xytext=(560, -300), fontsize=12, color=RED,
                arrowprops=dict(arrowstyle="-|>", color=RED, linewidth=1.4), va="center")
    ax.legend(loc="upper right", frameon=False, fontsize=12)
    style.save(fig, OUT / "product-underflows-sum-of-logs-does-not.svg", "The natural log of 0.5 to the power n, with the smallest positive float marked",
               "A line chart. The horizontal axis is the number of fair-coin flips n from 0 to 1300. The blue line is the natural log of the probability of the whole run, minus 0.693 times n, "
               "falling steadily to about minus 900. A dashed red line near minus 744 marks the smallest positive float. The plain product of the probabilities reaches that floor at n = 1074 "
               "and is 0.0 from 1075 on, while the sum of the logs keeps going.")


if __name__ == "__main__":
    captured = sys.argv[1] if len(sys.argv) > 1 else "loglik.out.txt"
    figure_sum_anatomy()
    figure_exp_and_ln()
    figure_log_ruler()
    figure_underflow(captured)
