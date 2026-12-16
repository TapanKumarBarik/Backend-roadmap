"""Figures of content/ml/01-ml-foundations-and-evaluation/03-cross-validation-k-fold-stratified-and-time-based.

Needs numpy, matplotlib, scikit-learn and statsmodels. The numbers written on the pictures are read from the captured output of the lesson's programs, so the
picture and the text are the same run:

    python scripts/figures/ml/m01_03_cv.py w1.out.txt w2.out.txt w5_time.out.txt w6_k.out.txt [iris coverage folds k]
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from matplotlib.patches import Rectangle
from sklearn.model_selection import KFold, TimeSeriesSplit
from statsmodels.datasets import co2
from style import AMBER, AMBER_TEXT, INK, MUTED, RED

OUT = style.ROOT / "content/ml/01-ml-foundations-and-evaluation/03-cross-validation-k-fold-stratified-and-time-based/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"


def need(text, pattern):
    m = re.search(pattern, text)
    if not m:
        raise SystemExit(f"not found in the captured output: {pattern}")
    return m.groups()


def iris(p2):
    text = Path(p2).read_text(encoding="utf-8")
    rows = []
    for label, key in (("no shuffling", r"KFold\(3\), no shuffling"), ("shuffled", r"KFold\(3, shuffle=True\)"), ("stratified", r"StratifiedKFold\(3\)")):
        (vals, mean) = need(text, key + r"\s+fold accuracies \[([^\]]*)\]\s+mean ([\d.]+)")
        rows.append((label, [float(v) for v in vals.split()], float(mean)))
    fig = style.new_figure(7.4, 4.6)
    style.heading(fig, "3 folds of the sorted iris file", "Accuracy of each fold; 150 flowers, 50 of each species in a row")
    ax = fig.add_axes([0.1, 0.27, 0.86, 0.58])
    x = np.arange(3)
    for k, (label, vals, mean) in enumerate(rows):
        off = (k - 1) * 0.27
        colour = RED if k == 0 else (AMBER if k == 1 else BLUE)
        ax.bar(x + off, vals, width=0.25, color=colour, zorder=3, label=f"{label}, mean {mean:.3f}")
        for xi, v in zip(x + off, vals):
            ax.text(xi, v + 0.02, f"{v:.2f}", ha="center", va="bottom", fontsize=12, color=INK)
    ax.set_xticks(x)
    ax.set_xticklabels(["fold 1", "fold 2", "fold 3"])
    ax.set_ylim(0, 1.95)
    ax.set_yticks([0, 0.5, 1.0])
    ax.set_ylabel("accuracy")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", frameon=False, fontsize=12, ncol=1)
    fig.text(0.04, 0.085, "In file order each fold is one species, and the training part has none of it.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.04, "The same model and data score 0.000 or 0.97 depending on the cut.", fontsize=12, color=MUTED)
    a, b, c = rows
    style.save(fig, OUT / "iris-fold-scores.svg", "Fold accuracies of 3-fold cross-validation on the sorted iris file",
               f"Grouped bars of the accuracy of each of 3 folds on the iris data. Without shuffling every fold scores {a[1][0]:.2f} (mean {a[2]:.3f}); with shuffling the folds score {b[1][0]:.2f}, {b[1][1]:.2f} and {b[1][2]:.2f} (mean {b[2]:.3f}); stratified they score {c[1][0]:.2f}, {c[1][1]:.2f} and {c[1][2]:.2f} (mean {c[2]:.3f}).")


def coverage(p1):
    text = Path(p1).read_text(encoding="utf-8")
    rows = re.findall(r"^\s*(\d+)\s+([\d.]+)\s+\+/- ([\d.]+)\s+\+/- ([\d.]+)\s+(\d+)%$", text, flags=re.M)
    assert len(rows) == 4
    n = [int(r[0]) for r in rows]
    naive = [float(r[2]) for r in rows]
    actual = [float(r[3]) for r in rows]
    cover = [int(r[4]) for r in rows]
    fig = style.new_figure(7.4, 4.9)
    style.heading(fig, "How often the usual 95% bar covers the truth", "Small data sets drawn from 569 real tumour samples, 5-fold cross-validation each")
    ax = fig.add_axes([0.1, 0.25, 0.86, 0.5])
    ax.bar(range(4), cover, width=0.55, color=AMBER, zorder=3)
    ax.axhline(95, color=RED, linewidth=1.6, linestyle=(0, (4, 3)), zorder=4)
    ax.text(3.45, 96.5, "95% is what the bar claims", color=RED, fontsize=12, ha="right", va="bottom")
    for i, v in enumerate(cover):
        ax.text(i, v + 1.2, f"{v}%", ha="center", va="bottom", fontsize=12, color=INK)
        ax.text(i, 4, f"bar \u00b1{naive[i]:.3f}\nreal \u00b1{actual[i]:.3f}", ha="center", va="bottom", fontsize=12, color=INK)
    ax.set_xticks(range(4))
    ax.set_xticklabels([f"{v} rows" for v in n])
    ax.set_ylim(0, 105)
    ax.set_ylabel("draws where the truth was inside")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    fig.text(0.04, 0.085, "'bar' is the usual 1.96 standard errors of the five fold scores; 'real' is the typical gap", fontsize=12, color=MUTED)
    fig.text(0.04, 0.04, "between the cross-validation score and the model's score on rows left out.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "error-bar-coverage.svg", "How often the usual 95% error bar of cross-validation covers the truth",
               f"Bars of how often the truth lay inside the usual 95% error bar, for data sets of {n[0]}, {n[1]}, {n[2]} and {n[3]} rows: {cover[0]}%, {cover[1]}%, {cover[2]}% and {cover[3]}%, all below the 95% line. The usual bar at 100 rows is plus or minus {naive[2]:.3f}, the real typical error {actual[2]:.3f}.")


def folds_co2(p5):
    text = Path(p5).read_text(encoding="utf-8")
    res = {}
    for name, a, b, c in re.findall(r"^(forest on the date|line plus yearly wave)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)$", text, flags=re.M):
        res[name] = (float(a), float(b), float(c))
    assert len(res) == 2
    weekly = co2.load_pandas().data["co2"]
    monthly = weekly.resample("MS").mean().interpolate()
    t = (monthly.index.year + (monthly.index.month - 1) / 12).to_numpy()
    n = len(t)
    fig = style.new_figure(7.4, 6.3)
    style.heading(fig, "Which months each fold tests", "Monthly CO2 at Mauna Loa, 526 months from 1958 to 2001; 5 folds")
    shuf = list(KFold(5, shuffle=True, random_state=0).split(t))
    walk = list(TimeSeriesSplit(5).split(t))
    for panel, (splits, title, y0) in enumerate(((shuf, "shuffled folds", 0.55), (walk, "time-ordered folds", 0.17))):
        ax = fig.add_axes([0.14, y0, 0.82, 0.30])
        for f, (train, test) in enumerate(splits):
            y = 4 - f
            mask = np.zeros(n, dtype=bool)
            mask[test] = True
            used = np.zeros(n, dtype=bool)
            used[train] = True
            for flag, colour in ((False, GREY), (True, AMBER)):
                cells = (mask == flag) & (mask | used)
                edges = np.flatnonzero(np.diff(np.concatenate([[0], cells.astype(int), [0]])))
                runs = [(t[a], t[b - 1] - t[a] + 1 / 12) for a, b in zip(edges[::2], edges[1::2])]
                ax.broken_barh(runs, (y - 0.32, 0.64), facecolors=colour, linewidth=0, zorder=2 if not flag else 3, rasterized=True)
        ax.set_yticks(range(5))
        ax.set_yticklabels([f"fold {5 - i}" for i in range(5)])
        ax.set_ylim(-0.6, 4.6)
        ax.set_xlim(t[0] - 0.5, t[-1] + 0.5)
        ax.set_xticks([1960, 1970, 1980, 1990, 2000])
        ax.set_title(title, loc="left", fontsize=12, fontweight="bold")
        ax.spines["left"].set_visible(False)
        ax.tick_params(axis="y", length=0)
        ax.grid(True, axis="x")
        ax.set_axisbelow(True)
    forest, line = res["forest on the date"], res["line plus yearly wave"]
    fig.text(0.04, 0.075, "Grey: training months, amber: test months. Mean error, shuffled then time-ordered:", fontsize=12, color=MUTED)
    fig.text(0.04, 0.045, f"forest on the date {forest[0]:.2f} and {forest[1]:.2f} ppm; line plus yearly wave", fontsize=12, color=MUTED)
    fig.text(0.04, 0.015, f"{line[0]:.2f} and {line[1]:.2f} ppm.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "co2-fold-layout.svg", "Test months of shuffled and of time-ordered folds",
               f"Two panels of 5 folds over the 526 months of the Mauna Loa CO2 record. With shuffled folds the test months (amber) are scattered between training months (grey). With time-ordered folds each test block follows its training months. Mean absolute error: forest on the date {forest[0]:.2f} ppm shuffled and {forest[1]:.2f} ppm time-ordered; line plus yearly wave {line[0]:.2f} and {line[1]:.2f} ppm.")


def choice_k(p6):
    text = Path(p6).read_text(encoding="utf-8")
    (truth,) = need(text, r"accuracy ([\d.]+)")
    rows = re.findall(r"^\s*(\d+)\s+(\d+)\s+([\d.]+)\s+(-?[\d.]+)\s+([\d.]+)\s+(\d+)$", text, flags=re.M)
    assert len(rows) == 5
    ks = [int(r[0]) for r in rows]
    means = [float(r[2]) for r in rows]
    spreads = [float(r[4]) for r in rows]
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "How the number of folds changes the score", "400 digit images, logistic regression, 30 shuffles for each k")
    ax = fig.add_axes([0.12, 0.25, 0.84, 0.5])
    ax.errorbar(range(5), means, yerr=spreads, fmt="o", color=BLUE, ecolor=BLUE, capsize=5, markersize=7, linewidth=1.8, zorder=3)
    ax.axhline(float(truth), color=RED, linewidth=1.6, linestyle=(0, (4, 3)), zorder=2)
    ax.text(4.4, float(truth) + 0.002, f"trained on all 400, tested on the other 1,397: {truth}", color=RED, fontsize=12, ha="right", va="bottom")
    for i, (m, s) in enumerate(zip(means, spreads)):
        ax.text(i + 0.1, m - s - 0.003, f"{m:.3f}", ha="left", va="top", fontsize=12, color=INK)
    ax.set_xticks(range(5))
    ax.set_xticklabels([f"k = {k}" for k in ks])
    ax.set_xlim(-0.5, 4.5)
    ax.set_ylim(0.895, 0.965)
    ax.set_ylabel("mean cv accuracy")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    fig.text(0.04, 0.085, "Dots: mean over 30 shuffles; bars: one standard deviation of them.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.04, "Fewer folds train on fewer rows, so the score is lower. The y-axis does not start at 0.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "choice-of-k.svg", "Mean cross-validation accuracy for k = 2, 3, 5, 10 and 20",
               f"Dots with spread bars for 5 values of k on 400 digit images: " + ", ".join(f"k = {k} gives {m:.3f} (spread {s:.4f})" for k, m, s in zip(ks, means, spreads)) + f". The red line at {truth} is the accuracy of a model trained on all 400 images and tested on the other 1,397. The y-axis does not start at 0.")


if __name__ == "__main__":
    p1, p2, p5, p6 = sys.argv[1:5]
    which = set(sys.argv[5:]) or {"iris", "coverage", "folds", "k"}
    if "iris" in which:
        iris(p2)
    if "coverage" in which:
        coverage(p1)
    if "folds" in which:
        folds_co2(p5)
    if "k" in which:
        choice_k(p6)
