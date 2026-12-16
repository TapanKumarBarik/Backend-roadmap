"""Figures of content/ml/03-linear-models-and-svm/00-ordinary-least-squares-and-normal-equation.

Needs numpy, matplotlib and statsmodels (for the Engel data). The correct-digits chart does not compute anything of its own: it runs the lesson's own
program (the code block whose docstring starts with "How many digits of the answer survive?") and reads the table it prints, so the chart and the
lesson's "Observed output" can never disagree.
"""
import contextlib
import io
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import style
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, RED, RULE, SUBTLE, TINT

MODULE = style.ROOT / "content/ml/03-linear-models-and-svm/00-ordinary-least-squares-and-normal-equation"
OUT = MODULE / "images"
style.setup()

X_COMMON = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5]
QUARTET = {
    "I": (X_COMMON, [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68]),
    "II": (X_COMMON, [9.14, 8.14, 8.74, 8.77, 9.26, 8.10, 6.13, 3.10, 9.13, 7.26, 4.74]),
    "III": (X_COMMON, [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73]),
    "IV": ([8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8], [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.50, 5.56, 7.91, 6.89]),
}
NOTES = {
    "I": ("noise around a line", (11.5, 3.2)),
    "II": ("a curve, not a line", (10.5, 3.0)),
    "III": ("one outlier drags the line", (13.0, 12.74)),
    "IV": ("one point decides the slope", (19.0, 12.5)),
}


def anscombe():
    fig = style.new_figure(7, 6.6)
    style.heading(fig, "Four datasets, one least-squares line", "In every panel: y = 3.00 + 0.50x and R² = 0.67 (Anscombe, 1973)")
    axes = fig.subplots(2, 2, sharex=True, sharey=True, gridspec_kw={"left": 0.1, "right": 0.97, "bottom": 0.09, "top": 0.86, "hspace": 0.12, "wspace": 0.08}).ravel()
    xs = np.array([3, 20])
    for ax, (name, (x, y)) in zip(axes, QUARTET.items()):
        ax.grid(True, axis="both")
        ax.set_axisbelow(True)
        ax.plot(xs, 3.0 + 0.5 * xs, color=AMBER_TEXT, lw=3, zorder=2)
        ax.scatter(x, y, s=58, color=INK, edgecolor=style.PAPER, linewidth=1.4, zorder=3)
        ax.set_xlim(2, 21)
        ax.set_ylim(2, 14)
        ax.set_xticks([5, 10, 15, 20])
        ax.set_yticks([4, 8, 12])
        ax.text(0.04, 0.93, name, transform=ax.transAxes, fontsize=14, fontweight="bold", color=MUTED, va="top")
        text, (px, py) = NOTES[name]
        ax.annotate(text, xy=(px, py), xytext=(0.96, 0.08 if name in ("III", "IV") else 0.08), textcoords="axes fraction", ha="right", va="bottom",
                    fontsize=12, color=INK, arrowprops={"arrowstyle": "-|>", "color": MUTED, "lw": 1.3, "shrinkA": 4, "shrinkB": 5} if name in ("III", "IV") else None)
    style.save(fig, OUT / "anscombe-quartet.svg", "Anscombe's quartet",
               "Four scatter plots with the same least-squares line, y = 3.00 + 0.50x, and the same R squared of 0.67. The first is a noisy line, "
               "the second a curve, the third a line with one outlier, and in the fourth a single point at x = 19 decides the slope.")


def bowl():
    x = np.array([1, 2, 3, 4, 5.0])
    y = np.array([2, 3, 5, 4, 6.0])
    m, b = np.meshgrid(np.linspace(0, 1.8, 120), np.linspace(-0.8, 3.4, 120))
    rss = sum((yi - b - m * xi) ** 2 for xi, yi in zip(x, y))
    fig = style.new_figure(7, 5.6)
    style.heading(fig, "The error is a bowl, and least squares is its bottom", "RSS for every line y = b + m·x through five points")
    ax = fig.add_axes([0.12, 0.13, 0.84, 0.71])
    levels = [1.9, 3, 5, 8, 13, 21, 34]
    ax.contourf(m, b, rss, levels=[1.9] + levels[1:] + [1000], colors=["#f6e3c8", "#f1d3a8", "#ecc388", "#e9b36a", "#e9a053", "#d98a37", "#c4741f"][: len(levels)], alpha=0.85)
    cs = ax.contour(m, b, rss, levels=levels[1:], colors=[MUTED], linewidths=1.0)
    ax.clabel(cs, fmt="%g", fontsize=12, inline=True)
    ax.plot([0.9], [1.3], marker="*", markersize=20, color=INK, markeredgecolor=style.PAPER, zorder=5)
    ax.annotate("least squares\nm 0.9, b 1.3, RSS 1.9", xy=(0.9, 1.3), xytext=(1.08, 0.15), fontsize=12, color=INK, ha="left", va="center",
                bbox={"boxstyle": "round,pad=0.3", "facecolor": style.PAPER, "edgecolor": "none", "alpha": 0.9},
                arrowprops={"arrowstyle": "-|>", "color": INK, "lw": 1.4, "shrinkB": 8})
    gm, gb = 0.3, 2.6
    g_rss = float(sum((yi - gb - gm * xi) ** 2 for xi, yi in zip(x, y)))
    ax.plot([gm], [gb], marker="o", markersize=10, color=RED, markeredgecolor=style.PAPER, zorder=5)
    ax.annotate(f"a guess: RSS {g_rss:.1f}", xy=(gm, gb), xytext=(0.45, 3.05), fontsize=12, color=RED, ha="left", va="center",
                bbox={"boxstyle": "round,pad=0.25", "facecolor": style.PAPER, "edgecolor": "none", "alpha": 0.9},
                arrowprops={"arrowstyle": "-|>", "color": RED, "lw": 1.2, "shrinkB": 6})
    ax.set_xlabel("slope m")
    ax.set_ylabel("intercept b")
    ax.set_xlim(0, 1.8)
    ax.set_ylim(-0.8, 3.4)
    ax.spines[["top", "right"]].set_visible(False)
    style.save(fig, OUT / "squared-error-bowl.svg", "The squared-error bowl",
               "Contour plot of the residual sum of squares for every slope and intercept through five points. The contours form a tilted oval valley. "
               "The least-squares line, slope 0.9 and intercept 1.3 with a residual sum of squares of 1.9, sits at the bottom. A guessed line sits higher up the bowl.")


def engel():
    import statsmodels.api as sm

    df = sm.datasets.engel.load_pandas().data
    X = sm.add_constant(df["income"])
    fit = sm.OLS(df["foodexp"], X).fit()
    fig = style.new_figure(7, 7.8)
    style.heading(fig, "Food spending and income, 235 households (1857)", None)
    top = fig.add_axes([0.12, 0.54, 0.84, 0.36])
    top.grid(True)
    top.set_axisbelow(True)
    top.scatter(df["income"], df["foodexp"], s=26, color=INK, alpha=0.5, edgecolor="none", zorder=3)
    xs = np.array([df["income"].min(), df["income"].max()])
    top.plot(xs, fit.params["const"] + fit.params["income"] * xs, color=AMBER_TEXT, lw=3, zorder=4)
    top.text(0.97, 0.07, f"food = {fit.params['const']:.0f} + {fit.params['income']:.3f} × income\nR² = {fit.rsquared:.2f}", transform=top.transAxes, ha="right", va="bottom", fontsize=12, color=INK)
    top.set_xlabel("annual income (Belgian francs)")
    top.set_ylabel("annual food spending")
    bottom = fig.add_axes([0.12, 0.08, 0.84, 0.36])
    bottom.grid(True)
    bottom.set_axisbelow(True)
    fitted = fit.fittedvalues
    bottom.scatter(fitted, fit.resid, s=26, color=INK, alpha=0.5, edgecolor="none", zorder=3)
    bottom.axhline(0, color=AMBER_TEXT, lw=2.4, zorder=4)
    order = np.argsort(fitted.to_numpy())
    spreads = []
    for chunk in np.array_split(order, 3):
        lo, hi = fitted.iloc[chunk].min(), fitted.iloc[chunk].max()
        sd = fit.resid.iloc[chunk].std()
        spreads.append(sd)
        bottom.add_patch(plt.Rectangle((lo, -2 * sd), hi - lo, 4 * sd, facecolor=TINT, edgecolor=style.AMBER, lw=1.2, alpha=0.7, zorder=1))
    bottom.text(0.03, 0.96, "boxes: ±2 standard deviations of the residuals\n" + f"poorest third {spreads[0]:.0f} · middle {spreads[1]:.0f} · richest {spreads[2]:.0f}",
                transform=bottom.transAxes, ha="left", va="top", fontsize=12, color=AMBER_TEXT)
    bottom.set_xlabel("fitted food spending")
    bottom.set_ylabel("residual")
    bottom.set_ylim(-640, 700)
    style.save(fig, OUT / "engel-food-income.svg", "Engel's food spending data and the fitted line",
               "Top: food spending against income for 235 households, with the least-squares line, food = 147 + 0.485 times income, R squared 0.83. "
               "Bottom: the residuals against the fitted values. They fan out as spending grows: the spread is about 48 for the poorest third of households and 173 for the richest third.")


def digits_chart():
    """Run the lesson's own program and read its table."""
    readme = (MODULE / "README.md").read_text(encoding="utf-8")
    match = re.search(r"```python\n(\"\"\"How many digits of the answer survive\?.*?)```", readme, flags=re.S)
    if not match:
        raise SystemExit("the digits program is not in the lesson's README yet: build the lesson first")
    buffer = io.StringIO()
    with contextlib.redirect_stdout(buffer):
        exec(compile(match.group(1), "lesson-digits-program", "exec"), {"__name__": "lesson"})
    table = [tuple(float(v) for v in m.groups()) for m in re.finditer(r"^\s*(\d+)\s+([\d.]+) digits\s+([\d.]+) digits$", buffer.getvalue(), flags=re.M)]
    degree = [int(r[0]) for r in table]
    normal = [r[1] for r in table]
    qr = [r[2] for r in table]
    fig = style.new_figure(7, 4.9)
    style.heading(fig, "How many digits of the answer survive", "Fitting y = 1 + x + … + xᵈ at x = 0…20: every true coefficient is exactly 1")
    ax = fig.add_axes([0.1, 0.14, 0.86, 0.68])
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.axhline(16, color=SUBTLE, lw=1.2, ls=(0, (5, 4)))
    ax.text(11.2, 16.35, "a float64 holds about 16 digits", ha="right", va="bottom", fontsize=12, color=MUTED)
    ax.plot(degree, qr, color=INK, lw=3, marker="o", markersize=8, zorder=4)
    ax.plot(degree, normal, color=AMBER_TEXT, lw=3, marker="s", markersize=8, zorder=4)
    ax.text(6.35, 9.1, "QR", color=INK, fontsize=13, fontweight="bold", ha="left")
    ax.text(5.2, 3.3, "normal equations", color=AMBER_TEXT, fontsize=13, fontweight="bold", ha="right")
    ax.annotate("no digits left", xy=(8, 0.0), xytext=(6.0, 1.0), fontsize=12, color=AMBER_TEXT, ha="right", va="center",
                arrowprops={"arrowstyle": "-|>", "color": AMBER_TEXT, "lw": 1.3, "shrinkB": 5})
    ax.set_xlabel("degree of the polynomial (more columns, more nearly collinear)")
    ax.set_ylabel("correct digits")
    ax.set_xlim(0.6, 11.4)
    ax.set_ylim(-0.6, 17.6)
    ax.set_xticks(range(1, 12))
    ax.set_yticks([0, 4, 8, 12, 16])
    style.save(fig, OUT / "digits-lost-normal-equations-vs-qr.svg", "Correct digits against polynomial degree",
               "Line chart of how many correct digits two least-squares solvers keep as the polynomial degree grows from 1 to 11. Both lose digits, "
               "the normal equations much faster: they keep none from degree 8, while QR still has about 6 digits there and 1 digit at degree 11.")


if __name__ == "__main__":
    anscombe()
    bowl()
    engel()
    if "--no-digits" not in sys.argv:
        digits_chart()
