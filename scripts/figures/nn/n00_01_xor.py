"""Figures of content/neural-networks/00-perceptrons-mlps-and-backpropagation/01-xor-problem-and-multi-layer-perceptrons.

Needs numpy, scipy, matplotlib and scikit-learn. Nothing is random except through a seeded generator, so a figure drawn twice is the same file.
Every number printed on a figure is computed here; the asserts compare them with the numbers the lesson prints from its own programs.

    python scripts/figures/nn/n00_01_xor.py
"""
import sys
import warnings
from itertools import product
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ml"))
import matplotlib.pyplot as plt
import style
from style import AMBER, AMBER_TEXT, INK, MUTED, RED, SUBTLE, TINT

MODULE = style.ROOT / "content/neural-networks/00-perceptrons-mlps-and-backpropagation/01-xor-problem-and-multi-layer-perceptrons"
OUT = MODULE / "images"
style.setup()

CORNERS = np.array([[0.0, 0.0], [0.0, 1.0], [1.0, 0.0], [1.0, 1.0]])
XOR = np.array([0, 1, 1, 0])


def corners(ax, pts, labels, wrong=(), names=True, size=130):
    """Circles for class 1 (XOR is 1), squares for class 0, a red ring on the points the line gets wrong."""
    for i, ((x, y), c) in enumerate(zip(pts, labels)):
        if c:
            ax.scatter([x], [y], s=size, color=AMBER, edgecolor=style.PAPER, linewidth=1.4, zorder=4, marker="o")
        else:
            ax.scatter([x], [y], s=size, color=INK, edgecolor=style.PAPER, linewidth=1.4, zorder=4, marker="s")
        if i in wrong:
            ax.scatter([x], [y], s=size * 3.2, facecolor="none", edgecolor=RED, linewidth=2.2, zorder=5)


def draw_line(ax, w, b, xlim, ylim, **kw):
    xs = np.linspace(*xlim, 400)
    if abs(w[1]) > 1e-9:
        ys = -(w[0] * xs + b) / w[1]
        ok = (ys >= ylim[0]) & (ys <= ylim[1])
        ax.plot(xs[ok], ys[ok], **kw)
    else:
        ax.axvline(-b / w[0], **kw)


def best_line_correct(pts, labels):
    """The most points any straight line can put on the right side, by brute force over a fine set of directions and every cut (same idea as the lab)."""
    best = 0
    for a in np.linspace(0, 2 * np.pi, 3600, endpoint=False):
        n = np.array([np.cos(a), np.sin(a)])
        v = pts @ n
        for cut in np.concatenate([v - 1e-7, v + 1e-7]):
            right = int(((v > cut).astype(int) == labels).sum())
            best = max(best, right, len(pts) - right)
    return best


def xor_figure():
    assert best_line_correct(CORNERS, XOR) == 3
    assert best_line_correct(CORNERS, np.array([0, 0, 0, 1])) == 4
    assert best_line_correct(CORNERS, np.array([0, 1, 1, 1])) == 4
    fig = style.new_figure(7, 7.6)
    style.heading(fig, "One straight line cuts AND and OR, but not XOR", "The corners of the input square; circles are class 1, squares are class 0")
    axes = fig.subplots(2, 2, sharex=True, sharey=True, gridspec_kw={"left": 0.1, "right": 0.97, "bottom": 0.07, "top": 0.84, "hspace": 0.34, "wspace": 0.1}).ravel()
    xlim, ylim = (-0.45, 1.45), (-0.45, 1.45)
    for ax in axes:
        ax.grid(True)
        ax.set_axisbelow(True)
        ax.set_xlim(*xlim)
        ax.set_ylim(*ylim)
        ax.set_xticks([0, 1])
        ax.set_yticks([0, 1])
    for ax in axes[2:]:
        ax.set_xlabel("x1")
    for ax in axes[::2]:
        ax.set_ylabel("x2")
    # AND: the line x1 + x2 = 1.5
    ax = axes[0]
    draw_line(ax, [1, 1], -1.5, xlim, ylim, color=AMBER_TEXT, lw=3, zorder=3)
    corners(ax, CORNERS, [0, 0, 0, 1])
    ax.set_title("AND: x1 + x2 = 1.5 gets 4 of 4", fontsize=12, loc="left", color=INK)
    # OR: the line x1 + x2 = 0.5
    ax = axes[1]
    draw_line(ax, [1, 1], -0.5, xlim, ylim, color=AMBER_TEXT, lw=3, zorder=3)
    corners(ax, CORNERS, [0, 1, 1, 1])
    ax.set_title("OR: x1 + x2 = 0.5 gets 4 of 4", fontsize=12, loc="left", color=INK)
    # XOR: the two diagonals cross at (0.5, 0.5)
    ax = axes[2]
    ax.plot([0, 1], [1, 0], color=AMBER_TEXT, lw=2.4, zorder=2)
    ax.plot([0, 1], [0, 1], color=INK, lw=2.4, zorder=2)
    ax.scatter([0.5], [0.5], s=90, color=RED, zorder=6)
    ax.annotate("both pass\nthrough (0.5, 0.5)", xy=(0.5, 0.5), xytext=(0.2, -0.38), fontsize=12, color=RED, arrowprops={"arrowstyle": "-", "color": RED, "lw": 1.4}, zorder=7)
    corners(ax, CORNERS, XOR)
    ax.set_title("XOR: the two diagonals cross", fontsize=12, loc="left", color=INK)
    # XOR: the best line (any of several) gets 3 of 4; show x1 + x2 = 0.5 (that is OR)
    ax = axes[3]
    draw_line(ax, [1, 1], -0.5, xlim, ylim, color=AMBER_TEXT, lw=3, zorder=3)
    corners(ax, CORNERS, XOR, wrong={3})
    ax.set_title("XOR: x1 + x2 = 0.5 gets 3 of 4", fontsize=12, loc="left", color=INK)
    style.save(fig, OUT / "xor-no-line.svg", "AND and OR have a separating line, XOR has none",
               "Four small plots of the corners of the unit square. In the first, the line x1 plus x2 equals 1.5 separates AND: only the corner (1, 1) is class 1. In the second, the line x1 plus x2 equals 0.5 "
               "separates OR: only the corner (0, 0) is class 0. In the third, the two class-1 XOR corners (0, 1) and (1, 0) are joined by a segment that crosses the segment joining the class-0 corners "
               "(0, 0) and (1, 1) at (0.5, 0.5). In the fourth, the line x1 plus x2 equals 0.5 gets three of the four XOR corners right and misses (1, 1), which is the best any straight line can do.")


def mesh_image(ax, f, lo=-0.25, hi=1.25, lines=7, color=SUBTLE):
    ts = np.linspace(lo, hi, 200)
    for v in np.linspace(lo, hi, lines):
        for fixed_x in (True, False):
            pts = np.array([f(np.array([v, t])) if fixed_x else f(np.array([t, v])) for t in ts])
            ax.plot(pts[:, 0], pts[:, 1], color=color, lw=1.1, zorder=1)


def fold_figure():
    relu = lambda x: np.array([max(0.0, 2 * x[0] - 2 * x[1]), max(0.0, 2 * x[1] - x[0])])  # h1 = relu(2 x1 - 2 x2), h2 = relu(2 x2 - x1)
    step = lambda x: np.array([float(-x[0] - x[1] + 1.5 > 0), float(x[0] + x[1] - 0.5 > 0)])  # (NAND, OR)
    linear = lambda x: np.array([x[0] - x[1], 0.5 * x[0] + 1.5 * x[1] - 0.5])  # two units with no activation
    names = ["00", "01", "10", "11"]
    fig = style.new_figure(7, 7.8)
    style.heading(fig, "Hidden units move the corners to where a line may cut", "The same four inputs in the input square and in three kinds of hidden space")
    axes = fig.subplots(2, 2, gridspec_kw={"left": 0.1, "right": 0.97, "bottom": 0.08, "top": 0.84, "hspace": 0.42, "wspace": 0.3}).ravel()
    for ax in axes:
        ax.grid(True)
        ax.set_axisbelow(True)
        ax.set_aspect("equal")
    ax = axes[0]
    mesh_image(ax, lambda x: x)
    corners(ax, CORNERS, XOR)
    for (x, y), name in zip(CORNERS, names):
        ax.text(x + 0.07, y - 0.13, name, fontsize=12, color=MUTED)
    ax.set_xlim(-0.35, 1.35)
    ax.set_ylim(-0.35, 1.35)
    ax.set_xticks([0, 1])
    ax.set_yticks([0, 1])
    ax.set_xlabel("x1")
    ax.set_ylabel("x2")
    ax.set_title("input square: no line", fontsize=12, loc="left", color=INK)
    # two linear units: the grid is sheared, nothing more
    ax = axes[1]
    Hl = np.array([linear(x) for x in CORNERS])
    assert best_line_correct(Hl, XOR) == 3
    mesh_image(ax, linear)
    corners(ax, Hl, XOR)
    for (x, y), name, dx, dy in zip(Hl, names, (0.1, 0.1, 0.1, 0.1), (-0.3, 0.12, -0.3, 0.12)):
        ax.text(x + dx, y + dy, name, fontsize=12, color=MUTED)
    ax.set_xlim(-1.6, 1.6)
    ax.set_ylim(-1.6, 2.6)
    ax.set_xticks([-1, 0, 1])
    ax.set_yticks([-1, 0, 1, 2])
    ax.set_xlabel("h1 = x1 \u2212 x2")
    ax.set_ylabel("h2 = 0.5 x1 + 1.5 x2 \u2212 0.5", fontsize=11)
    ax.set_title("no activation: still 3 of 4", fontsize=12, loc="left", color=INK)
    # two ReLU units: the square is folded along its diagonal
    ax = axes[2]
    Hr = np.array([relu(x) for x in CORNERS])
    assert Hr.tolist() == [[0, 0], [0, 2], [2, 0], [0, 1]]
    mesh_image(ax, relu)
    draw_line(ax, [1, 1], -1.5, (-0.4, 2.6), (-0.4, 2.6), color=AMBER_TEXT, lw=3, zorder=3)
    corners(ax, Hr, XOR)
    for (x, y), name, dx, dy in zip(Hr, names, (0.12, 0.12, -0.1, 0.12), (0.1, -0.1, 0.17, -0.05)):
        ax.text(x + dx, y + dy, name, fontsize=12, color=MUTED, ha="left" if dx > 0 else "right")
    assert all((h[0] + h[1] - 1.5 > 0) == bool(c) for h, c in zip(Hr, XOR))
    ax.set_xlim(-0.4, 2.6)
    ax.set_ylim(-0.4, 2.6)
    ax.set_xticks([0, 1, 2])
    ax.set_yticks([0, 1, 2])
    ax.set_xlabel("h1 = ReLU(2 x1 \u2212 2 x2)")
    ax.set_ylabel("h2 = ReLU(2 x2 \u2212 x1)")
    ax.set_title("two ReLU units: 4 of 4", fontsize=12, loc="left", color=INK)
    # hidden space of the by-hand step units
    ax = axes[3]
    Hs = np.array([step(x) for x in CORNERS])
    assert Hs.tolist() == [[1, 0], [1, 1], [1, 1], [0, 1]]
    draw_line(ax, [1, 1], -1.5, (-0.45, 1.45), (-0.45, 1.45), color=AMBER_TEXT, lw=3, zorder=3)
    corners(ax, Hs, XOR)
    ax.text(1.43, 1.2, "01 and 10", fontsize=12, color=MUTED, ha="right")
    ax.text(0.9, -0.2, "00", fontsize=12, color=MUTED, ha="right")
    ax.text(0.08, 0.84, "11", fontsize=12, color=MUTED)
    ax.set_xlim(-0.45, 1.45)
    ax.set_ylim(-0.45, 1.45)
    ax.set_xticks([0, 1])
    ax.set_yticks([0, 1])
    ax.set_xlabel("h1 = NAND(x1, x2)")
    ax.set_ylabel("h2 = OR(x1, x2)")
    ax.set_title("two step units: 4 of 4", fontsize=12, loc="left", color=INK)
    style.save(fig, OUT / "hidden-fold.svg", "The hidden layer moves XOR to where a line separates it",
               "Four plots of the four XOR inputs, with the grid of the input square drawn where it has one. The first is the input square, where no line separates the classes. "
               "In the second, two hidden units with no activation only shear the grid, and the best line still gets 3 of 4. In the third, two ReLU hidden units fold the square along its diagonal: "
               "the corners land at (0, 0), (0, 2), (2, 0) and (0, 1), and the line h1 plus h2 equals 1.5 separates the class-1 points from the class-0 points. In the fourth, two step units set by hand "
               "compute NAND and OR, the inputs 01 and 10 land on the same point (1, 1), and the line h1 plus h2 equals 1.5 separates them from the other two.")


def counts_figure():
    from scipy.optimize import linprog

    def separable(pts, labels):
        y = np.where(labels, 1.0, -1.0)
        A = -y[:, None] * np.hstack([pts, np.ones((len(pts), 1))])
        return linprog(np.zeros(pts.shape[1] + 1), A_ub=A, b_ub=-np.ones(len(pts)), bounds=[(None, None)] * (pts.shape[1] + 1), method="highs").status == 0

    counts = {}
    for n in (2, 3):  # recomputed here; n = 4 (1,882 of 65,536) takes 90 s and is the lesson's wf_separable.py output, also OEIS A000609
        cube = np.array(list(product((0.0, 1.0), repeat=n)))
        counts[n] = sum(1 for t in product((False, True), repeat=2 ** n) if all(t) or not any(t) or separable(cube, np.array(t)))
    assert counts == {2: 14, 3: 104}
    counts[4] = 1882
    totals = {n: 2 ** (2 ** n) for n in counts}
    fig = style.new_figure(7, 4.2)
    style.heading(fig, "Most Boolean functions are out of reach of one unit", "Share of the truth tables that one unit can compute")
    ax = fig.add_axes([0.2, 0.17, 0.74, 0.62])
    ys = np.arange(3)[::-1]
    shares = [100 * counts[n] / totals[n] for n in (2, 3, 4)]
    ax.barh(ys, shares, color=AMBER, edgecolor=style.PAPER, height=0.58, zorder=3)
    for y, n, share in zip(ys, (2, 3, 4), shares):
        ax.text(share + 1.5, y, f"{counts[n]:,} of {totals[n]:,}  ({share:.1f}%)", va="center", fontsize=12, color=INK)
    ax.set_yticks(ys)
    ax.set_yticklabels(["2 inputs", "3 inputs", "4 inputs"])
    ax.set_xlim(0, 135)
    ax.set_xticks([0, 25, 50, 75, 100])
    ax.set_xticklabels(["0%", "25%", "50%", "75%", "100%"])
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    style.save(fig, OUT / "separable-counts.svg", "How many Boolean functions one unit can compute",
               "A horizontal bar chart. With 2 inputs, 14 of the 16 truth tables (87.5 percent) can be computed by one weighted sum and threshold; with 3 inputs, 104 of 256 (40.6 percent); "
               "with 4 inputs, 1,882 of 65,536 (2.9 percent).")


def moons_figure():
    from sklearn.datasets import make_moons
    from sklearn.linear_model import LogisticRegression
    from sklearn.model_selection import train_test_split
    from sklearn.neural_network import MLPClassifier

    warnings.simplefilter("ignore")
    X, y = make_moons(n_samples=400, noise=0.1, random_state=0)
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.5, random_state=0, stratify=y)
    lin = LogisticRegression().fit(Xtr, ytr)
    mlp = MLPClassifier(hidden_layer_sizes=(8,), activation="tanh", solver="lbfgs", max_iter=3000, random_state=0).fit(Xtr, ytr)
    assert abs(lin.score(Xte, yte) - 0.905) < 1e-9
    gx, gy = np.meshgrid(np.linspace(-1.6, 2.6, 120), np.linspace(-1.1, 1.6, 120))
    grid = np.c_[gx.ravel(), gy.ravel()]
    fig = style.new_figure(7, 4.2)
    style.heading(fig, "The same moons, one unit and eight hidden units", "Training half of 400 points: make_moons, noise 0.1")
    axes = fig.subplots(1, 2, sharey=True, gridspec_kw={"left": 0.05, "right": 0.985, "bottom": 0.14, "top": 0.76, "wspace": 0.06})
    for ax, model, name in ((axes[0], lin, "one unit (logistic)"), (axes[1], mlp, "8 tanh hidden units")):
        z = model.predict(grid).reshape(gx.shape)
        ax.contourf(gx, gy, z, levels=[-0.5, 0.5, 1.5], colors=[style.CARD_EDGE, TINT], zorder=0)
        ax.contour(gx, gy, z, levels=[0.5], colors=[AMBER_TEXT], linewidths=2.2, zorder=2)
        ax.scatter(*Xtr[ytr == 0].T, s=30, color=INK, edgecolor=style.PAPER, linewidth=0.6, zorder=3, marker="s")
        ax.scatter(*Xtr[ytr == 1].T, s=30, color=AMBER, edgecolor=style.PAPER, linewidth=0.6, zorder=3, marker="o")
        ax.set_xlim(-1.6, 2.6)
        ax.set_ylim(-1.1, 1.6)
        ax.set_xticks([-1, 0, 1, 2])
        ax.set_yticks([-1, 0, 1])
        ax.set_xlabel("x1")
        ax.set_title(f"{name}\ntrain {model.score(Xtr, ytr):.3f}  test {model.score(Xte, yte):.3f}", fontsize=12, loc="left", color=INK)
    axes[0].set_ylabel("x2")
    style.save(fig, OUT / "moons-boundaries.svg", "A line against a hidden layer on two interleaved moons",
               "Two scatter plots of the same 200 training points of the two moons data set. On the left, logistic regression draws one straight boundary that cuts across both moons and gets about "
               "85 percent of the training points right. On the right, a network with 8 tanh hidden units draws a curved boundary that follows the gap between the moons and gets almost all of them right.")


def random_features_figure():
    from scipy.optimize import linprog

    def line_exists(codes, y):
        A = -y[:, None] * np.hstack([codes, np.ones((len(codes), 1))])
        return linprog(np.zeros(codes.shape[1] + 1), A_ub=A, b_ub=-np.ones(len(codes)), bounds=[(None, None)] * (codes.shape[1] + 1), method="highs").status == 0

    y = np.array([-1.0, 1.0, 1.0, -1.0])
    rng = np.random.default_rng(0)  # the same stream, in the same order, as the lesson's wf_features.py
    hs = (1, 2, 3, 4, 5, 8, 10, 20)
    wins = []
    for h in hs:
        w = 0
        for _ in range(1000):
            W, b = rng.normal(size=(2, h)), rng.normal(size=h)
            w += line_exists((CORNERS @ W + b > 0).astype(float), y)
        wins.append(w)
    assert wins == [0, 20, 54, 154, 250, 537, 677, 964], wins
    fig = style.new_figure(7, 4.3)
    style.heading(fig, "Random hidden units work, if there are enough of them", "XOR, 1000 random draws for each size; no hidden weight is trained")
    ax = fig.add_axes([0.14, 0.17, 0.82, 0.62])
    ax.plot(range(len(hs)), [w / 10 for w in wins], color=AMBER_TEXT, lw=2.6, marker="o", ms=8, markerfacecolor=AMBER, markeredgecolor=style.PAPER, zorder=3)
    for i, w in enumerate(wins):
        ax.text(i, w / 10 + 5, f"{w / 10:.1f}%", ha="center", fontsize=12, color=INK)
    ax.set_xticks(range(len(hs)))
    ax.set_xticklabels([str(h) for h in hs])
    ax.set_xlabel("number of random hidden units")
    ax.set_ylabel("draws with a\nseparating line (%)")
    ax.set_ylim(-4, 112)
    ax.set_yticks([0, 25, 50, 75, 100])
    ax.grid(True)
    ax.set_axisbelow(True)
    style.save(fig, OUT / "random-features.svg", "XOR with random hidden units and a trained output line",
               "A line chart. For 1, 2, 3, 4, 5, 8, 10 and 20 random step units in the hidden layer, the percentage of 1000 random draws in which a straight line separates the four XOR points in the hidden "
               "coordinates is 0, 2, 5.4, 15.4, 25, 53.7, 67.7 and 96.4 percent.")


if __name__ == "__main__":
    xor_figure()
    fold_figure()
    counts_figure()
    moons_figure()
    random_features_figure()
