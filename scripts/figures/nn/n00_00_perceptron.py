"""Figures of content/neural-networks/00-perceptrons-mlps-and-backpropagation/00-biological-neurons-to-artificial-perceptrons.

Needs numpy, matplotlib and scikit-learn (for Iris). Nothing is random except through a seeded generator, so a figure drawn twice is the same file.
Every number printed on a figure is computed here by the same rule as the lesson's programs; the asserts below compare them with the numbers the lesson prints.

    python scripts/figures/nn/n00_00_perceptron.py
"""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ml"))
import matplotlib.pyplot as plt
import style
from style import AMBER, AMBER_TEXT, INK, MUTED, RED, SUBTLE, TINT

MODULE = style.ROOT / "content/neural-networks/00-perceptrons-mlps-and-backpropagation/00-biological-neurons-to-artificial-perceptrons"
OUT = MODULE / "images"
style.setup()

POINTS = [((2, 1), +1), ((1, 3), -1), ((3, 2), +1), ((0, 2), -1)]


def trace(points):
    """The perceptron rule on the points in order: a list of (index, w, b) after each mistake."""
    w, b, steps = np.zeros(2), 0.0, []
    for _ in range(100):
        changed = False
        for i, ((x1, x2), y) in enumerate(points):
            if y * (w @ np.array([x1, x2]) + b) <= 0:
                w, b, changed = w + y * np.array([x1, x2]), b + y, True
                steps.append((i, w.copy(), b))
        if not changed:
            return steps
    raise RuntimeError("no convergence")


def draw_points(ax, points, ring=None, size=110):
    for i, ((x1, x2), y) in enumerate(points):
        if y > 0:
            ax.scatter([x1], [x2], s=size, color=AMBER, edgecolor=style.PAPER, linewidth=1.4, zorder=4, marker="o")
        else:
            ax.scatter([x1], [x2], s=size, color=INK, edgecolor=style.PAPER, linewidth=1.4, zorder=4, marker="s")
        if ring == i:
            ax.scatter([x1], [x2], s=size * 3.2, facecolor="none", edgecolor=RED, linewidth=2.2, zorder=5)


def draw_line(ax, w, b, xlim, ylim, **kw):
    """The line w.x + b = 0 clipped to the axes."""
    xs = np.linspace(*xlim, 200)
    if abs(w[1]) > 1e-9:
        ys = -(w[0] * xs + b) / w[1]
        ok = (ys >= ylim[0]) & (ys <= ylim[1])
        ax.plot(xs[ok], ys[ok], **kw)
    else:
        ax.axvline(-b / w[0], **kw)


def steps_figure():
    steps = trace(POINTS)
    assert [(i, w.tolist(), b) for i, w, b in steps] == [(0, [2.0, 1.0], 1.0), (1, [1.0, -2.0], 0.0), (2, [4.0, 0.0], 1.0), (3, [4.0, -2.0], 0.0)], "the lesson's trace changed"
    fig = style.new_figure(7, 7.2)
    style.heading(fig, "Four mistakes, four moves of the line", "The perceptron rule on the four points of section 1, one update per panel")
    axes = fig.subplots(2, 2, sharex=True, sharey=True, gridspec_kw={"left": 0.09, "right": 0.97, "bottom": 0.08, "top": 0.86, "hspace": 0.2, "wspace": 0.08}).ravel()
    xlim, ylim = (-0.6, 4.6), (-0.6, 4.2)
    for ax, (k, (i, w, b)) in zip(axes, enumerate(steps, start=1)):
        ax.grid(True)
        ax.set_axisbelow(True)
        draw_line(ax, w, b, xlim, ylim, color=AMBER_TEXT, lw=3, zorder=3)
        draw_points(ax, POINTS, ring=i)
        ax.set_xlim(*xlim)
        ax.set_ylim(*ylim)
        ax.set_xticks([0, 2, 4])
        ax.set_yticks([0, 2, 4])
        ax.set_title(f"update {k}: w = ({w[0]:g}, {w[1]:g}), b = {b:g}", fontsize=12, loc="left", color=INK)
    fig.text(0.04, 0.012, "circle: label +1, square: label \u22121, red ring: the point that caused the update", fontsize=12, color=MUTED, va="bottom")
    style.save(fig, OUT / "boundary-steps.svg", "The perceptron line after each of four updates",
               "Four small scatter plots of the same four points, two with label plus one and two with label minus one. In each panel the decision line has moved after one more "
               "update, and the point that caused the update is ringed. After the fourth update the line separates the two classes.")


def geometry_figure():
    w, b = np.array([4.0, -2.0]), 0.0  # the final weights of the lesson's run
    norm = float(np.linalg.norm(w))
    fig = style.new_figure(7, 5.6)
    style.heading(fig, "The weight vector is the normal of the line", "The line 4\u00b7x1 \u2212 2\u00b7x2 = 0 that the perceptron ended with")
    ax = fig.add_axes([0.1, 0.1, 0.86, 0.74])
    xlim, ylim = (-1.0, 4.6), (-1.2, 4.2)
    ax.grid(True)
    ax.set_axisbelow(True)
    gammas = [y * (w @ np.array(p) + b) / norm for p, y in POINTS]
    gamma = min(gammas)
    # the band of half-width gamma around the line
    for sign in (+1, -1):
        draw_line(ax, w, b + sign * gamma * norm, xlim, ylim, color=SUBTLE, lw=1.6, ls="--", zorder=2)
    draw_line(ax, w, b, xlim, ylim, color=AMBER_TEXT, lw=3.2, zorder=3)
    draw_points(ax, POINTS)
    ax.annotate("", xy=(0.0 + 4.0 / norm * 1.6, 0.0 - 2.0 / norm * 1.6), xytext=(0, 0), arrowprops={"arrowstyle": "-|>", "color": INK, "lw": 2.2}, zorder=6)
    ax.text(1.65, -0.7, "w = (4, \u22122)\npoints into the +1 side", fontsize=12, color=INK, ha="left", va="center")
    # signed distance of the point (3, 2)
    p = np.array([3.0, 2.0])
    d = (w @ p + b) / norm
    foot = p - d * w / norm
    ax.plot([p[0], foot[0]], [p[1], foot[1]], color=INK, lw=1.6, zorder=5)
    ax.text(2.35, 2.55, f"signed distance of (3, 2): {d:.2f}", fontsize=12, color=INK, ha="left", va="bottom")
    ax.text(0.04, 0.96, f"margin of this line: {gamma:.3f}\n(the dashed lines, closest point (1, 3))", transform=ax.transAxes, fontsize=12, color=MUTED, va="top")
    ax.set_xlim(*xlim)
    ax.set_ylim(*ylim)
    ax.set_xlabel("x1")
    ax.set_ylabel("x2")
    assert abs(gamma - 0.4472) < 1e-3 and abs(d - 1.7889) < 1e-3
    style.save(fig, OUT / "hyperplane-geometry.svg", "A decision line, its normal vector and its margin",
               "The four points with the line 4 x1 minus 2 x2 equals 0. An arrow from the origin shows the weight vector, perpendicular to the line and pointing to the plus one side. "
               "A segment from the point (3, 2) to the line shows its signed distance, 1.79. Dashed lines at distance 0.447 on both sides touch the closest point, (1, 3): that is the margin.")


def iris_data():
    from sklearn.datasets import load_iris

    iris = load_iris()
    keep = iris.target < 2
    return iris.data[keep], np.where(iris.target[keep] == 0, -1, 1), iris


def fit_order(X, y, order, max_epochs=1000):
    w, b, history = np.zeros(X.shape[1]), 0.0, []
    for _ in range(max_epochs):
        m = 0
        for i in order:
            if y[i] * (X[i] @ w + b) <= 0:
                w, b, m = w + y[i] * X[i], b + y[i], m + 1
        history.append(m)
        if m == 0:
            break
    return history


def bound_figure():
    X, y, _ = iris_data()
    rng = np.random.default_rng(0)  # the same generator and the same calls as the lesson's workflow
    counts = [sum(fit_order(X, y, rng.permutation(len(X)))) for _ in range(200)]
    in_file_order = sum(fit_order(X, y, np.arange(len(X))))
    assert (min(counts), max(counts), int(np.median(counts)), in_file_order) == (2, 23, 7, 5), "the lesson's numbers changed"
    fig = style.new_figure(7, 4.8)
    style.heading(fig, "Mistakes against the bound: Iris, setosa and versicolor", "200 random orders of the same 100 flowers")
    ax = fig.add_axes([0.1, 0.17, 0.86, 0.62])
    bins = np.arange(0.5, 25.5, 1)
    ax.hist(counts, bins=bins, color=AMBER, edgecolor=style.PAPER, zorder=3)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.set_xlim(0, 33)
    ax.set_xlabel("updates before a pass with no mistake")
    ax.set_ylabel("orders (out of 200)")
    ax.annotate(f"the bound\n(R/\u03b3)\u00b2 = 304.9\nis far to the right", xy=(32.6, 4), xytext=(25.5, 20), fontsize=12, color=AMBER_TEXT, ha="left",
                arrowprops={"arrowstyle": "-|>", "color": AMBER_TEXT, "lw": 1.6})
    ax.text(0.97, 0.96, f"fewest {min(counts)} \u00b7 median {int(np.median(counts))} \u00b7 most {max(counts)}\nfile order: {in_file_order}", transform=ax.transAxes, ha="right", va="top", fontsize=12, color=INK)
    style.save(fig, OUT / "mistakes-vs-bound.svg", "How many updates the perceptron needs on Iris, against its bound",
               "A histogram of the number of updates the perceptron rule needed to separate setosa from versicolor, over 200 random orders of the 100 flowers. "
               "The counts run from 2 to 23 with a median of 7. The Novikoff bound, 304.9, lies far to the right of every bar.")


def overlap_figure():
    from sklearn.datasets import load_iris

    iris = load_iris()
    keep = iris.target > 0
    X2, y2 = iris.data[keep], np.where(iris.target[keep] == 1, -1, 1)
    h_sep = fit_order(*iris_data()[:2], np.arange(100))
    h_over = fit_order(X2, y2, np.arange(len(X2)), max_epochs=200)
    assert h_sep == [2, 2, 1, 0] and h_over.count(0) == 0 and min(h_over) == 2 and max(h_over) == 4 and h_over[190:] == [3, 2, 2, 4, 4, 4, 3, 2, 2, 4], "the lesson's numbers changed"
    fig = style.new_figure(7, 4.6)
    style.heading(fig, "Mistakes per epoch: a line, or no line")
    ax = fig.add_axes([0.1, 0.17, 0.86, 0.68])
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.plot(range(1, len(h_over) + 1), h_over, color=INK, lw=1.8, zorder=3, label="versicolor vs virginica: no line separates them")
    ax.plot(range(1, len(h_sep) + 1), h_sep, color=AMBER_TEXT, lw=3, marker="o", markersize=7, zorder=4, label="setosa vs versicolor: a line exists")
    ax.annotate("zero mistakes in epoch 4", xy=(4, 0), xytext=(14, 0.55), fontsize=12, color=AMBER_TEXT, arrowprops={"arrowstyle": "-|>", "color": AMBER_TEXT, "lw": 1.4})
    ax.set_xlabel("epoch (one pass over the 100 flowers)")
    ax.set_ylabel("mistakes in the epoch")
    ax.set_xlim(0, 200)
    ax.set_ylim(-0.4, 7)
    ax.legend(loc="upper right", frameon=False, fontsize=12)
    style.save(fig, OUT / "no-line-no-stop.svg", "Mistakes per epoch with and without a separating line",
               "A line chart of the number of mistakes the perceptron makes in each epoch. For setosa against versicolor it falls to zero in epoch 4 and stops. "
               "For versicolor against virginica, which no line separates, it stays between 2 and 4 for all 200 epochs and never reaches zero.")


if __name__ == "__main__":
    steps_figure()
    geometry_figure()
    bound_figure()
    overlap_figure()
