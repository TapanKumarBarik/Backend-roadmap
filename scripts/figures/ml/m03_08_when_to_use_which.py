"""Figures of content/ml/03-linear-models-and-svm/08-when-to-use-which-linear-models-knn-naive-bayes-and-svm.

Needs only numpy and matplotlib. Every number a figure draws is READ from the "Observed output" blocks of the lesson's README, so a figure and the
text can never disagree: when a program is run again and its output pasted, running this script redraws the figures from the new numbers.
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import style
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, SUBTLE, TINT

MODULE = style.ROOT / "content/ml/03-linear-models-and-svm/08-when-to-use-which-linear-models-knn-naive-bayes-and-svm"
OUT = MODULE / "images"
style.setup()

MODELS = ["Logistic regression", "KNN (k=5)", "Gaussian NB", "Multinomial NB", "Linear SVM", "RBF SVM"]
# One colour, one marker and one line style per model, so the lines can be told apart without colour alone.
LOOK = {
    "Logistic regression": dict(color=INK, marker="o", ls="-"),
    "KNN (k=5)": dict(color=AMBER_TEXT, marker="s", ls="-"),
    "Gaussian NB": dict(color="#2f6f9f", marker="^", ls="-"),
    "Multinomial NB": dict(color=SUBTLE, marker="v", ls="--"),
    "Linear SVM": dict(color="#4c8a5b", marker="D", ls="--"),
    "RBF SVM": dict(color="#a3301c", marker="P", ls="-"),
}

TEXT = (MODULE / "README.md").read_text(encoding="utf-8")
BLOCKS = re.findall(r"```text\n(.*?)```", TEXT, flags=re.S)


def block_with(*needles):
    for b in BLOCKS:
        if all(n in b for n in needles):
            return b
    raise SystemExit(f"no output block with {needles}")


def sweep_table(block, title, count=6):
    """The first table after a line that starts with `title`: returns the x values and one row of numbers per x."""
    lines = block.splitlines()
    start = next(i for i, ln in enumerate(lines) if ln.startswith(title))
    rows = []
    for ln in lines[start + 2:]:
        if not ln.strip():
            break
        parts = ln.split()
        rows.append([float(p.rstrip("%")) for p in parts[:1 + count]])
    arr = np.array(rows)
    return arr[:, 0], arr[:, 1:]


def heatmap():
    block = block_with("wide: digits", "curved: generated")
    sets = {}
    current = None
    for ln in block.splitlines():
        m = re.match(r"(wide|large|noisy|curved):", ln)
        if m:
            current = m.group(1)
            sets[current] = []
        elif current and re.match(r"(logistic regression|k-nearest|Gaussian NB|multinomial NB|linear SVM|RBF SVM)\s", ln):
            sets[current].append(float(re.search(r"(\d\.\d{3}) \+/-", ln).group(1)))
    names = ["wide", "large", "noisy", "curved"]
    grid = np.array([sets[n] for n in names]).T  # models x data sets
    columns = ["Wide\n(64 pixels,\n249 rows)", "Large\n(50,000 rows,\n8 columns)", "Noisy\n(20% wrong\nlabels)", "Curved\n(two half-\nmoons)"]
    fig = style.new_figure(7, 5.0)
    style.heading(fig, "Mean test accuracy, six models on four tables", "Mean of 10 stratified splits; the best cell of each table is outlined")
    ax = fig.add_axes([0.25, 0.06, 0.72, 0.66])
    lo, hi = 0.78, 1.0
    ax.imshow(grid, cmap=plt.matplotlib.colors.LinearSegmentedColormap.from_list("amber", [PAPER, AMBER]), vmin=lo, vmax=hi, aspect="auto")
    for i in range(grid.shape[0]):
        for j in range(grid.shape[1]):
            ax.text(j, i, f"{grid[i, j]:.3f}", ha="center", va="center", fontsize=12, color=INK)
    for j in range(grid.shape[1]):
        for i in np.flatnonzero(grid[:, j] >= grid[:, j].max() - 1e-9):  # a tie outlines every tied cell
            ax.add_patch(plt.Rectangle((j - 0.5, i - 0.5), 1, 1, fill=False, edgecolor=INK, linewidth=3.0, zorder=5))
    ax.set_xticks(range(4), columns, fontsize=11)
    ax.xaxis.tick_top()
    ax.set_yticks(range(6), MODELS)
    ax.tick_params(length=0)
    for s in ax.spines.values():
        s.set_visible(False)
    ax.set_xticks(np.arange(-0.5, 4, 1), minor=True)
    ax.set_yticks(np.arange(-0.5, 6, 1), minor=True)
    ax.grid(which="minor", color=PAPER, linewidth=2)
    ax.tick_params(which="minor", length=0)
    print("heatmap:", grid.round(3).tolist(), "best rows", [[MODELS[i] for i in np.flatnonzero(grid[:, j] >= grid[:, j].max() - 1e-9)] for j in range(4)])
    style.save(fig, OUT / "accuracy-heatmap.svg", "Accuracy of six models on four tables",
               "A heat map: six models in rows, four tables in columns, each cell the mean test accuracy over 10 splits, with the best cell of each table outlined.")


def legend_below(fig, ax_for_handles):
    handles, labels = ax_for_handles.get_legend_handles_labels()
    fig.legend(handles, labels, loc="lower center", ncol=3, frameon=False, fontsize=11, bbox_to_anchor=(0.5, 0.0), handlelength=2.6, columnspacing=1.6)


def lines(ax, x, y, ylabel, logx=False, logy=False):
    for k, name in enumerate(MODELS):
        ax.plot(x, y[:, k], label=name, linewidth=2.0, markersize=6, **LOOK[name])
    if logx:
        ax.set_xscale("log")
    if logy:
        ax.set_yscale("log")
    ax.set_ylabel(ylabel)
    ax.grid(True, axis="y")


def time_vs_rows():
    block = block_with("exponent: time grows like n")
    n, fit = sweep_table(block, "fit time in milliseconds")
    _, pred = sweep_table(block, "predict time for 5,000 rows")
    fig = style.new_figure(7, 4.9)
    style.heading(fig, "Time against the number of training rows", "Log scales; the same six models, 8 columns")
    ax1 = fig.add_axes([0.15, 0.27, 0.34, 0.55])
    ax2 = fig.add_axes([0.62, 0.27, 0.34, 0.55])
    lines(ax1, n, fit, "milliseconds", logx=True, logy=True)
    lines(ax2, n, pred, "", logx=True, logy=True)
    for ax, t in ((ax1, "Fit"), (ax2, "Predict 5,000 rows")):
        ax.set_title(t, fontsize=12, loc="left")
        ax.set_xlabel("training rows")
        ax.set_xticks([500, 2000, 8000], ["500", "2,000", "8,000"])
        ax.minorticks_off()
    for ax in (ax1, ax2):
        ax.set_yticks([1, 10, 100, 1000], ["1", "10", "100", "1,000"])
    legend_below(fig, ax1)
    print("time-vs-rows: fit last row", fit[-1].tolist(), "predict last row", pred[-1].tolist())
    style.save(fig, OUT / "time-vs-rows.svg", "Fit and predict time against the number of rows",
               "Two log-log panels against 500 to 16,000 training rows. Fit time of the RBF SVM rises from 3 ms to 1,912 ms; every other model stays under 7 ms. "
               "Predict time of the RBF SVM rises from 51 ms to 1,189 ms and KNN from 11 ms to 44 ms; the others stay below 2 ms.")


def accuracy_vs_columns():
    block = block_with("5 informative columns")
    d, acc = sweep_table(block, "test accuracy (5 informative")
    fig = style.new_figure(7, 4.7)
    style.heading(fig, "Accuracy as columns of noise are added", "1,000 rows to fit, 5 informative columns, the rest random")
    ax = fig.add_axes([0.11, 0.27, 0.86, 0.55])
    lines(ax, d, acc, "test accuracy", logx=True)
    ax.set_xlabel("number of columns")
    ax.set_xticks(d, [f"{int(v):,}" for v in d])
    ax.minorticks_off()
    ax.set_ylim(0.5, 1.0)
    legend_below(fig, ax)
    print("accuracy-vs-columns: first row", acc[0].tolist(), "last row", acc[-1].tolist())
    style.save(fig, OUT / "accuracy-vs-columns.svg", "Accuracy against the number of columns",
               "Test accuracy against 5 to 1,280 columns with 1,000 training rows and five informative columns. KNN falls from 0.969 to 0.563, the RBF SVM from 0.969 to 0.786, "
               "logistic regression and the linear SVM to about 0.795, and Gaussian naive Bayes only to 0.868.")


def label_noise():
    block = block_with("training labels flipped")
    lines_ = block.splitlines()
    start = next(i for i, ln in enumerate(lines_) if "training labels flipped" in ln)
    rows = []
    for ln in lines_[start + 1:]:
        if not ln.strip():
            break
        parts = ln.split()
        rows.append([float(parts[0].rstrip("%"))] + [float(p) for p in parts[1:7]])
    arr = np.array(rows)
    x, acc = arr[:, 0], arr[:, 1:]
    fig = style.new_figure(7, 4.7)
    style.heading(fig, "Accuracy as training labels are flipped", "Breast cancer table, 398 rows to fit; the test labels are right")
    ax = fig.add_axes([0.11, 0.27, 0.86, 0.55])
    lines(ax, x, acc, "test accuracy")
    ax.set_xlabel("share of training labels flipped (%)")
    ax.set_xticks(x, [f"{int(v)}" for v in x])
    ax.set_ylim(0.6, 1.0)
    legend_below(fig, ax)
    print("label-noise: first row", acc[0].tolist(), "last row", acc[-1].tolist())
    style.save(fig, OUT / "label-noise.svg", "Accuracy against the share of wrong training labels",
               "Test accuracy against 0 to 40 percent of training labels flipped. Gaussian naive Bayes stays between 0.904 and 0.939; the RBF SVM falls from 0.971 to 0.866; "
               "logistic regression and the linear SVM fall from 0.97 to about 0.78; KNN falls from 0.965 to 0.669.")


if __name__ == "__main__":
    heatmap()
    time_vs_rows()
    accuracy_vs_columns()
    label_noise()
