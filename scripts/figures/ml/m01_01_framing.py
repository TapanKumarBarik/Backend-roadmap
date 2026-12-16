"""Figures of content/ml/01-ml-foundations-and-evaluation/01-problem-framing-supervised-unsupervised-rl.

Needs numpy and matplotlib. The numbers written on the pictures are read from the captured output of the lesson's programs (pass the four paths:
p1_ladder.out.txt p2_clusters.out.txt p3_fewlabels.out.txt w2_0.out.txt), so the picture and the text are the same run.

    python scripts/figures/ml/m01_01_framing.py p1_ladder.out.txt p2_clusters.out.txt p3_fewlabels.out.txt w2_0.out.txt [error clusters labels ranking]
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from style import AMBER, AMBER_TEXT, INK, MUTED, RED

OUT = style.ROOT / "content/ml/01-ml-foundations-and-evaluation/01-problem-framing-supervised-unsupervised-rl/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"


def error_vs_order(p1):
    text = Path(p1).read_text(encoding="utf-8")
    rows = re.findall(r"^([ABCD]): .{44,50}?\s+([\d.]+)\s+([\d.]+)\s+(\d+) of 11$", text, flags=re.M)
    assert len(rows) == 4, rows
    names = ["A: average", "B: body-mass\nindex", "C: ridge", "D: C plus 100"]
    rmse = [float(r[1]) for r in rows]
    pairs = [float(r[2]) for r in rows]
    hits = [int(r[3]) for r in rows]
    fig = style.new_figure(7.4, 4.9)
    style.heading(fig, "Error of the numbers and quality of the order differ", "111 diabetes patients judged; 20 have a high progression")
    ax = fig.add_axes([0.1, 0.27, 0.38, 0.48])
    colours = [GREY, GREY, AMBER, AMBER]
    ax.bar(range(4), rmse, color=colours, zorder=3)
    for i, v in enumerate(rmse):
        ax.text(i, v + 3, f"{v:.1f}", ha="center", fontsize=12, color=INK)
    ax.set_title("error (RMSE), lower is better", loc="left", fontsize=12, fontweight="bold")
    ax.set_xticks(range(4))
    ax.set_xticklabels(["A", "B", "C", "D"])
    ax.set_ylim(0, 170)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax2 = fig.add_axes([0.58, 0.27, 0.38, 0.48])
    ax2.bar(range(4), pairs, color=colours, zorder=3)
    for i, v in enumerate(pairs):
        ax2.text(i, v + 0.015, f"{v:.3f}", ha="center", fontsize=12, color=INK)
        ax2.text(i, 0.05, f"{hits[i]}/11", ha="center", fontsize=12, color=INK)
    ax2.set_title("pairs in the right order", loc="left", fontsize=12, fontweight="bold")
    ax2.set_xticks(range(4))
    ax2.set_xticklabels(["A", "B", "C", "D"])
    ax2.set_ylim(0, 1.0)
    ax2.grid(True, axis="y")
    ax2.set_axisbelow(True)
    fig.text(0.04, 0.175, "A average, B body-mass index, C ridge regression, D is C plus 100.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.125, "Foot of the right bars: high patients among the first 11.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.075, "C and D have the same order at errors 56.5 and 117.9.", fontsize=12, color=MUTED)
    assert rmse[2] == 56.5 and rmse[3] == 117.9 and hits[2] == hits[3] == 6
    style.save(fig, OUT / "error-vs-order.svg", "Error of four scorers against the quality of their order on diabetes patients",
               f"Two bar charts for four scorers on 111 held-out diabetes patients. Error (RMSE): A {rmse[0]}, B {rmse[1]}, C {rmse[2]}, D {rmse[3]}. Share of high/not-high pairs in the right order: A {pairs[0]:.3f}, B {pairs[1]:.3f}, C {pairs[2]:.3f}, D {pairs[3]:.3f}. "
               f"Of the first 11 patients, {hits[0]}, {hits[1]}, {hits[2]} and {hits[3]} are high. Scorer D is C shifted by 100: its error is larger and its order is the same.")


def clusters(p2):
    text = Path(p2).read_text(encoding="utf-8")
    rows = [(int(a), float(b.replace(",", "")), float(c), float(d)) for a, b, c, d in re.findall(r"^\s+(\d+)\s+([\d,]+)\s+([\d.]+)\s+([\d.]+)$", text, flags=re.M)]
    assert len(rows) == 13
    k = np.array([r[0] for r in rows])
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "No answer key: three judgements of k-means disagree", "1,797 handwritten digits, k from 2 to 14; the digits are 10 true classes")
    ax = fig.add_axes([0.11, 0.26, 0.37, 0.5])
    ax.plot(k, [r[1] / 1e6 for r in rows], color=BLUE, linewidth=2.2, marker="o", markersize=4)
    ax.set_title("inertia (millions)", loc="left", fontsize=12, fontweight="bold")
    ax.set_xlabel("k")
    ax.set_xticks([2, 6, 10, 14])
    ax.set_ylim(0.9, 2.0)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.text(14, 1.85, "falls at every k", ha="right", fontsize=12, color=BLUE)
    ax2 = fig.add_axes([0.6, 0.26, 0.36, 0.5])
    ax2.plot(k, [r[2] for r in rows], color=AMBER, linewidth=2.2, marker="o", markersize=4, label="silhouette (no labels)")
    ax2.plot(k, [r[3] for r in rows], color=RED, linewidth=2.2, marker="s", markersize=4, label="agreement with digits")
    ax2.set_xlabel("k")
    ax2.set_xticks([2, 6, 10, 14])
    ax2.set_ylim(0, 0.95)
    ax2.grid(True, axis="y")
    ax2.set_axisbelow(True)
    ax2.legend(loc="upper left", frameon=False, fontsize=12, bbox_to_anchor=(0.0, 1.18))
    best_s = max(rows, key=lambda r: r[2])
    best_a = max(rows, key=lambda r: r[3])
    fig.text(0.04, 0.115, f"Silhouette peaks at k = {best_s[0]} ({best_s[2]:.3f}); agreement with the digits at k = {best_a[0]} ({best_a[3]:.3f}).", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "The inertia keeps falling, so it cannot choose k.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "kmeans-no-answer-key.svg", "Inertia, silhouette and agreement with the true digits for k-means with k from 2 to 14",
               f"Left: the inertia falls from {rows[0][1]:,.0f} at k = 2 to {rows[-1][1]:,.0f} at k = 14, at every step. Right: the silhouette rises from {rows[0][2]:.3f} to a highest {best_s[2]:.3f} at k = {best_s[0]}; "
               f"the adjusted Rand index against the true digits is highest, {best_a[3]:.3f}, at k = {best_a[0]}.")


def labels(p3):
    text = Path(p3).read_text(encoding="utf-8")
    rows = re.findall(r"^(unsupervised: isolation forest, no labels|supervised, \d+ malignant labels)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)$", text, flags=re.M)
    assert len(rows) == 4
    names = ["no labels\n(isolation forest)", "3 labels", "12 labels", "20 labels"]
    mean = [float(r[1]) for r in rows]
    std = [float(r[2]) for r in rows]
    worst = [float(r[3]) for r in rows]
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "A few labels beat none, and the estimate is still noisy", "Breast cancer made rare: 10 malignant of 167 samples judged; 30 draws")
    ax = fig.add_axes([0.1, 0.28, 0.86, 0.46])
    x = np.arange(4)
    ax.bar(x, mean, yerr=std, color=[GREY, AMBER, AMBER, AMBER], capsize=5, zorder=3, error_kw=dict(ecolor=INK, linewidth=1.4))
    ax.scatter(x, worst, marker="v", color=RED, s=46, zorder=5, label="worst draw")
    for i, v in enumerate(mean):
        ax.text(i, 0.52, f"{v:.3f}", ha="center", fontsize=12, color=INK, fontweight="bold")
    ax.set_xticks(x)
    ax.set_xticklabels(names)
    ax.set_ylim(0.5, 1.05)
    ax.set_ylabel("AUC (0.5 is chance)")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper left", frameon=False, fontsize=12, bbox_to_anchor=(0.0, 1.14))
    fig.text(0.04, 0.115, "Bars are the mean over 30 draws, whiskers one standard deviation.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "Ten malignant test samples make every single AUC coarse.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "few-labels-auc.svg", "AUC of an unsupervised detector and of supervised models with 3, 12 and 20 labelled positives",
               f"Mean AUC over 30 draws on 167 judged samples, 10 of them malignant: {mean[0]:.3f} for an isolation forest that sees no labels, {mean[1]:.3f} with 3 malignant labels, {mean[2]:.3f} with 12 and {mean[3]:.3f} with 20. "
               f"The worst draws are {worst[0]:.3f}, {worst[1]:.3f}, {worst[2]:.3f} and {worst[3]:.3f}.")


def ranking(w2):
    text = Path(w2).read_text(encoding="utf-8")
    rows = re.findall(r"^([ABC]): .{40,48}?\s+([\d.]+)\s+([\d.]+)$", text, flags=re.M)
    assert len(rows) == 3, rows
    (rand,) = re.findall(r"a random order of each list\s+([\d.]+)", text)
    rmse = [float(r[1]) for r in rows]
    ndcg = [float(r[2]) for r in rows]
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "The lowest error does not give the best order", "400 users, 200 items (generated); judged on 12,000 new ratings")
    ax = fig.add_axes([0.1, 0.27, 0.38, 0.48])
    ax.bar(range(3), rmse, color=[GREY, GREY, AMBER], zorder=3)
    for i, v in enumerate(rmse):
        ax.text(i, v + 0.02, f"{v:.3f}", ha="center", fontsize=12, color=INK)
    ax.set_title("error (RMSE), lower is better", loc="left", fontsize=12, fontweight="bold")
    ax.set_xticks(range(3))
    ax.set_xticklabels(["A", "B", "C"])
    ax.set_ylim(0, 1.25)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax2 = fig.add_axes([0.58, 0.27, 0.38, 0.48])
    ax2.bar(range(3), ndcg, color=[GREY, AMBER, AMBER], zorder=3)
    ax2.axhline(float(rand), color=MUTED, linewidth=1.4, linestyle=(0, (4, 3)))
    for i, v in enumerate(ndcg):
        ax2.text(i, v + 0.01, f"{v:.3f}", ha="center", fontsize=12, color=INK)
    ax2.set_title("NDCG at 10, higher is better", loc="left", fontsize=12, fontweight="bold")
    ax2.set_xticks(range(3))
    ax2.set_xticklabels(["A", "B", "C"])
    ax2.set_ylim(0.5, 1.05)
    ax2.grid(True, axis="y")
    ax2.set_axisbelow(True)
    fig.text(0.04, 0.115, "A: the user's average. B: the item's quality. C: both.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, f"Dashed line: a random order, {float(rand):.3f}. A's scores are equal within a list.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "rating-error-vs-ranking.svg", "RMSE and NDCG at 10 of three rating models on generated data",
               f"Left, RMSE of A, B and C: {rmse[0]}, {rmse[1]} and {rmse[2]}. Right, NDCG at 10: {ndcg[0]}, {ndcg[1]} and {ndcg[2]}, against {rand} for a random order. A has a lower error than B and an order no better than random.")


if __name__ == "__main__":
    p1, p2, p3, w2 = sys.argv[1:5]
    which = set(sys.argv[5:]) or {"error", "clusters", "labels", "ranking"}
    if "error" in which:
        error_vs_order(p1)
    if "clusters" in which:
        clusters(p2)
    if "labels" in which:
        labels(p3)
    if "ranking" in which:
        ranking(w2)
