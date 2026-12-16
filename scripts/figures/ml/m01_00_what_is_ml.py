"""Figures of content/ml/01-ml-foundations-and-evaluation/00-what-is-machine-learning.

Needs numpy, matplotlib and scikit-learn. The numbers written on the pictures are read from the captured output of the lesson's programs (pass the four
paths: p1_ladder.out.txt p2_gap.out.txt p3_loss.out.txt w2_0.out.txt), so the picture and the text are the same run.

    python scripts/figures/ml/m01_00_what_is_ml.py p1_ladder.out.txt p2_gap.out.txt p3_loss.out.txt w2_0.out.txt [threshold gap loss curve]
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import train_test_split
from style import AMBER, AMBER_TEXT, INK, MUTED, RED

OUT = style.ROOT / "content/ml/01-ml-foundations-and-evaluation/00-what-is-machine-learning/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"


def need(text, pattern):
    m = re.search(pattern, text)
    if not m:
        raise SystemExit(f"not found in the captured output: {pattern}")
    return m.groups()


def accuracy(t, r, y):
    return float(((np.where(r > t, 0, 1)) == y).mean())


def threshold(p1):
    text = Path(p1).read_text(encoding="utf-8")
    t_best, mistakes = (float(v) for v in need(text, r"learned threshold: radius > ([\d.]+) with (\d+) mistakes"))
    train_acc, test_acc, base = (float(v) for v in need(text, r"training accuracy ([\d.]+)\s+test accuracy ([\d.]+)\s+always benign on the test samples ([\d.]+)"))
    t_peek, peek_acc = (float(v) for v in need(text, r"test samples: radius > ([\d.]+), test accuracy ([\d.]+)"))
    data = load_breast_cancer()
    X_train, X_test, y_train, y_test = train_test_split(data.data, data.target, test_size=0.25, stratify=data.target, random_state=0)
    r_train, r_test = X_train[:, 0], X_test[:, 0]
    assert abs(accuracy(t_best, r_train, y_train) - train_acc) < 0.0005 and abs(accuracy(t_best, r_test, y_test) - test_acc) < 0.0005, "the figure and the captured output disagree"
    grid = np.linspace(8, 25, 340)
    fig = style.new_figure(7.4, 5.2)
    style.heading(fig, "Every threshold, scored on two sets of samples", "Malignant if mean radius > t; 426 samples to learn from, 143 unseen")
    ax = fig.add_axes([0.11, 0.25, 0.85, 0.55])
    ax.plot(grid, [accuracy(t, r_train, y_train) for t in grid], color=BLUE, linewidth=2.2, label="training samples", zorder=4)
    ax.plot(grid, [accuracy(t, r_test, y_test) for t in grid], color=AMBER, linewidth=2.2, label="unseen samples", zorder=3)
    ax.axhline(base, color=MUTED, linewidth=1.4, linestyle=(0, (4, 3)), zorder=2)
    ax.text(24.8, base - 0.012, f"always benign: {base:.3f}", fontsize=12, color=MUTED, va="top", ha="right")
    ax.scatter([t_best], [train_acc], s=60, color=BLUE, zorder=6)
    ax.annotate(f"learned on the training samples\nt = {t_best:.2f}: {train_acc:.3f} on them, {test_acc:.3f} unseen", xy=(t_best, train_acc), xytext=(15.6, 0.45), fontsize=12, color=INK,
                arrowprops=dict(arrowstyle="-", color=INK, linewidth=1.1))
    ax.scatter([t_peek], [peek_acc], s=60, color=RED, marker="D", zorder=6)
    ax.annotate(f"chosen by looking at the unseen\nsamples: t = {t_peek:.2f}, {peek_acc:.3f}", xy=(t_peek, peek_acc), xytext=(8.3, 0.965), fontsize=12, color=RED,
                arrowprops=dict(arrowstyle="-", color=RED, linewidth=1.1))
    ax.set_xlim(8, 25)
    ax.set_ylim(0.3, 1.0)
    ax.set_xlabel("threshold t on the mean radius")
    ax.set_ylabel("accuracy")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper right", frameon=False, fontsize=12)
    fig.text(0.04, 0.095, "One threshold learned from 426 samples holds up on the 143.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.045, "Picking the best point on the unseen ones makes their score too good.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "threshold-sweep.svg", "Accuracy of every radius threshold on training and unseen breast cancer samples",
               f"Two accuracy curves over the threshold t on the mean radius, from 8 to 25. The curve on the 426 training samples peaks at {train_acc:.3f} at t = {t_best:.2f}, where the unseen samples score {test_acc:.3f}. "
               f"The always-benign line is {base:.3f}. A threshold chosen by looking at the 143 unseen samples, {t_peek:.2f}, scores {peek_acc:.3f} on them, which is no longer an honest score.")


def gap(p2):
    text = Path(p2).read_text(encoding="utf-8")
    rows = [(int(k), float(a), float(b)) for k, a, b in re.findall(r"^\s+(\d+)\s+([\d.]+)\s+([\d.]+)\s+[+-][\d.]+", text, flags=re.M)]
    assert len(rows) == 8
    rows = rows[::-1]  # k from 60 down to 1: more and more flexible, left to right
    x = np.arange(len(rows))
    train = np.array([r[1] for r in rows])
    test = np.array([r[2] for r in rows])
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "Following the examples closely fails on new ones", "Engel food spending, 235 households: 60 to learn from, 175 unseen")
    ax = fig.add_axes([0.11, 0.25, 0.85, 0.55])
    ax.fill_between(x, train, test, color=AMBER, alpha=0.18, zorder=1, linewidth=0)
    ax.plot(x, train, color=BLUE, linewidth=2.2, marker="o", markersize=6, label="households it learned from", zorder=4)
    ax.plot(x, test, color=AMBER, linewidth=2.2, marker="o", markersize=6, label="households it never saw", zorder=3)
    for xi, a, b in zip(x, train, test):
        if xi in (4, 7):
            ax.text(xi, b + 9, f"{b:.1f}", ha="center", va="bottom", fontsize=12, color=AMBER_TEXT)
            ax.text(xi, a - 9, f"{a:.1f}", ha="center", va="top", fontsize=12, color=BLUE)
        if xi == 0:
            ax.text(xi + 0.15, b + 9, f"{a:.1f} and {b:.1f}", ha="left", va="bottom", fontsize=12, color=INK)
    ax.set_xticks(x)
    ax.set_xticklabels([str(r[0]) for r in rows])
    ax.set_xlabel("neighbours averaged, k (fewer neighbours: more flexible)")
    ax.set_ylabel("mean absolute error (francs)")
    ax.set_ylim(-20, 235)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper right", frameon=False, fontsize=12)
    k_best = rows[int(np.argmin(test))][0]
    fig.text(0.04, 0.095, f"At k = 1 each household is answered by itself: error {rows[-1][1]:.1f} on the 60,", fontsize=12, color=MUTED)
    fig.text(0.04, 0.045, f"{rows[-1][2]:.1f} on the others. The lowest error on unseen households: k = {k_best}.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "generalization-gap.svg", "Training and test error of a nearest-neighbour model on the Engel households",
               f"Two lines over k = 60, 40, 20, 10, 5, 3, 2, 1 neighbours. The error on the 60 households learned from falls from {rows[0][1]:.1f} francs to {rows[-1][1]:.1f}; the error on the 175 unseen households "
               f"is {rows[0][2]:.1f} at k = 60, lowest at k = {k_best} ({min(test):.1f}), and {rows[-1][2]:.1f} at k = 1. The shaded band between the lines is the generalization gap.")


def loss(p3):
    text = Path(p3).read_text(encoding="utf-8")
    rows = [(float(c), float(a), float(b), float(c2), float(d)) for c, a, b, c2, d in re.findall(r"^\s+([\d.e+-]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)$", text, flags=re.M)]
    assert len(rows) == 9
    x = np.arange(len(rows))
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "The loss turns around while the accuracy hardly moves", "426 breast cancer samples; alpha falls as regularization weakens")
    labels = ["1e4", "1e3", "100", "10", "1", "0.1", "0.01", "1e-3", "1e-5"]
    ax = fig.add_axes([0.09, 0.30, 0.39, 0.46])
    ax.plot(x, [r[1] for r in rows], color=BLUE, linewidth=2.2, marker="o", markersize=5, label="learned from")
    ax.plot(x, [r[2] for r in rows], color=AMBER, linewidth=2.2, marker="o", markersize=5, label="unseen")
    ax.set_title("log loss", loc="left", fontsize=12, fontweight="bold")
    ax.set_xticks(x[::2])
    ax.set_xticklabels(labels[::2])
    ax.set_xlabel("alpha")
    ax.set_ylim(0, 2.0)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper left", frameon=False, fontsize=12)
    ax.text(7.9, rows[-1][2] - 0.05, f"{rows[-1][2]:.2f}", ha="right", va="top", fontsize=12, color=AMBER_TEXT)
    ax2 = fig.add_axes([0.58, 0.30, 0.39, 0.46])
    ax2.plot(x, [r[3] for r in rows], color=BLUE, linewidth=2.2, marker="o", markersize=5)
    ax2.plot(x, [r[4] for r in rows], color=AMBER, linewidth=2.2, marker="o", markersize=5)
    ax2.set_title("accuracy", loc="left", fontsize=12, fontweight="bold")
    ax2.set_xticks(x[::2])
    ax2.set_xticklabels(labels[::2])
    ax2.set_xlabel("alpha")
    ax2.set_ylim(0.85, 1.01)
    ax2.set_xlim(2, 8.3)
    ax2.grid(True, axis="y")
    ax2.set_axisbelow(True)
    ax2.text(2.1, 0.855, "1e4 and 1e3 are off the axis", fontsize=12, color=MUTED, va="bottom")
    best = min(rows, key=lambda r: r[2])
    fig.text(0.04, 0.115, f"Unseen log loss is lowest at alpha = {best[0]:g} ({best[2]:.3f}) and reaches {rows[-1][2]:.3f} at alpha = 1e-5,", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, f"while unseen accuracy only moves between {min(r[4] for r in rows[2:]):.3f} and {max(r[4] for r in rows):.3f}.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "loss-vs-accuracy.svg", "Log loss and accuracy of logistic regression as the regularization weakens",
               f"Two panels over alpha from 10000 down to 0.00001. Left: the log loss on the samples learned from falls from {rows[0][1]:.3f} to {rows[-1][1]:.4f}; on unseen samples it is lowest at alpha = {best[0]:g} ({best[2]:.4f}) and rises to {rows[-1][2]:.3f}. "
               f"Right: accuracy on unseen samples stays between {min(r[4] for r in rows[2:]):.3f} and {max(r[4] for r in rows):.3f} from alpha = 100 on, with training accuracy rising to {rows[-1][3]:.3f}.")


def curve(w2):
    text = Path(w2).read_text(encoding="utf-8")
    base = float(need(text, r"always the common answer: ([\d.]+)")[0])
    rows = [(int(a), float(b), float(c)) for a, b, c in re.findall(r"^\s+(\d+)\s+([\d.]+)\s+([\d.]+)\s+[\d.]+\s+[\d.]+", text, flags=re.M)]
    assert len(rows) == 8
    n = np.array([r[0] for r in rows])
    mean = np.array([r[1] for r in rows])
    std = np.array([r[2] for r in rows])
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "More examples help a lot at first, then very little", "Logistic regression, 30 draws per size, scored on 143 unseen samples")
    ax = fig.add_axes([0.11, 0.25, 0.85, 0.52])
    ax.fill_between(n, mean - std, mean + std, color=AMBER, alpha=0.25, linewidth=0, zorder=2)
    ax.plot(n, mean, color=AMBER, linewidth=2.4, marker="o", markersize=6, zorder=4)
    ax.axhline(base, color=MUTED, linewidth=1.4, linestyle=(0, (4, 3)))
    ax.text(5, base + 0.012, f"always the common answer: {base:.3f}", fontsize=12, color=MUTED, va="bottom")
    for size, m in ((4, rows[0][1]), (20, rows[2][1]), (80, rows[4][1]), (320, rows[6][1])):
        ax.text(size, m - 0.045, f"{m:.3f}", ha="center", va="top", fontsize=12, color=AMBER_TEXT)
    ax.set_xscale("log")
    ax.set_xticks([4, 10, 20, 40, 80, 160, 320])
    ax.set_xticklabels(["4", "10", "20", "40", "80", "160", "320"])
    ax.minorticks_off()
    ax.set_xlabel("training samples")
    ax.set_ylabel("accuracy on unseen samples")
    ax.set_ylim(0.5, 1.0)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    fig.text(0.04, 0.095, f"The band is one standard deviation: {rows[0][2]:.3f} at 4 samples, {rows[6][2]:.3f} at 320.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.045, "A small training set gives a lucky or an unlucky model.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "learning-curve.svg", "Accuracy on unseen breast cancer samples as the training set grows",
               f"Mean accuracy rises from {rows[0][1]:.3f} with 4 training samples to {rows[2][1]:.3f} with 20, {rows[4][1]:.3f} with 80 and {rows[6][1]:.3f} with 320, against {base:.3f} for always answering the common class. "
               f"The band of one standard deviation narrows from {rows[0][2]:.3f} to {rows[6][2]:.3f}.")


if __name__ == "__main__":
    p1, p2, p3, w2 = sys.argv[1:5]
    which = set(sys.argv[5:]) or {"threshold", "gap", "loss", "curve"}
    if "threshold" in which:
        threshold(p1)
    if "gap" in which:
        gap(p2)
    if "loss" in which:
        loss(p3)
    if "curve" in which:
        curve(w2)
