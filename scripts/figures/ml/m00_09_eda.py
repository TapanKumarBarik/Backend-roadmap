"""Figures of content/ml/00-python-data-stack-and-eda/09-systematic-eda-univariate-bivariate-and-leakage-checks.

Needs numpy, matplotlib, scikit-learn and statsmodels. The numbers written on the pictures are read from the captured output of the lesson's programs
(pass the three paths: p2_audit.out.txt p3_duplicates.out.txt p4_timesplit.out.txt), so the picture and the text are the same run.

    python scripts/figures/ml/m00_09_eda.py p2_audit.out.txt p3_duplicates.out.txt p4_timesplit.out.txt [auc duplicates time]
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from sklearn.datasets import load_breast_cancer
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import roc_auc_score
from statsmodels.datasets import macrodata
from style import AMBER, AMBER_TEXT, INK, MUTED, RED

OUT = style.ROOT / "content/ml/00-python-data-stack-and-eda/09-systematic-eda-univariate-bivariate-and-leakage-checks/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"


def need(text, pattern):
    m = re.search(pattern, text)
    if not m:
        raise SystemExit(f"not found in the captured output: {pattern}")
    return m.groups()


def auc(p2):
    text = Path(p2).read_text(encoding="utf-8")
    (count,) = need(text, r"\.\.\. (\d+) of 30 features have an AUC above 0\.9")
    weakest, weakest_auc = need(text, r"the weakest is (.+?) at ([\d.]+)")
    data = load_breast_cancer(as_frame=True)
    X, y = data.data, (data.target == 0).astype(int)
    strength = {c: roc_auc_score(y, X[c]) for c in X.columns}
    strength = {c: max(v, 1 - v) for c, v in strength.items()}
    ranked = sorted(strength.items(), key=lambda kv: -kv[1])
    assert sum(v > 0.9 for _, v in ranked) == int(count), "the figure and the captured output disagree"
    shown = ranked[:14]
    fig = style.new_figure(7.4, 6.2)
    style.heading(fig, "Each feature alone against the label", "569 biopsies, 30 features; AUC 0.5 is chance, 1.0 is a perfect split")
    ax = fig.add_axes([0.36, 0.24, 0.58, 0.62])
    names = [k for k, _ in shown]
    vals = [v for _, v in shown]
    ax.barh(range(len(shown)), vals, color=[AMBER if v > 0.9 else GREY for v in vals], height=0.7, zorder=3)
    ax.set_yticks(range(len(shown)))
    ax.set_yticklabels(names)
    ax.invert_yaxis()
    ax.set_xlim(0.5, 1.0)
    ax.axvline(0.9, color=RED, linewidth=1.6, linestyle=(0, (4, 3)), zorder=4)
    ax.set_xlabel("AUC of the feature alone")
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    ax.set_ylim(len(shown) - 0.4, -1.3)
    ax.text(0.9, -0.85, "flag at 0.9", color=RED, fontsize=12, ha="center", va="center")
    for i, v in enumerate(vals):
        ax.text(v - 0.006, i, f"{v:.3f}", color=INK, fontsize=12, ha="right", va="center", zorder=5)
    fig.text(0.04, 0.115, f"{count} of 30 features are above 0.9. The data's documentation says", fontsize=12, color=MUTED)
    fig.text(0.04, 0.075, "each is a measurement of the biopsy image, so none is a leak.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.035, f"The weakest is {weakest}, at {weakest_auc}.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "single-feature-auc-breast-cancer.svg", "Single-feature AUC of the breast cancer features",
               f"Horizontal bars of the AUC of the 14 strongest of 30 breast cancer features, from 0.975 for worst perimeter down to {ranked[13][1]:.3f}. {count} of the 30 are above the flag at 0.9, yet by the documentation none is a leak, "
               f"and the weakest, {weakest}, has {weakest_auc}.")


def duplicates(p3):
    text = Path(p3).read_text(encoding="utf-8")
    rows = {}
    for name, a, b in re.findall(r"^(nearest neighbour \(k=1\)|random forest|logistic regression)\s+([\d.]+)\s+([\d.]+)$", text, flags=re.M):
        rows[name] = (float(a), float(b))
    assert len(rows) == 3
    (shared,) = need(text, r"random rows\s+([\d.]+)%")
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "Copies of a record on both sides of the split", f"Every record twice: {shared}% of test rows have a copy in training")
    ax = fig.add_axes([0.1, 0.25, 0.86, 0.50])
    x = np.arange(3)
    for k, (colour, label, off) in enumerate(((AMBER, "random rows", -0.2), (BLUE, "whole records together", 0.2))):
        vals = [rows[m][k] for m in rows]
        ax.bar(x + off, vals, width=0.38, color=colour, zorder=3, label=label)
        for xi, v in zip(x + off, vals):
            ax.text(xi, v + 0.0012, f"{v:.3f}", ha="center", va="bottom", fontsize=12, color=INK)
    ax.set_ylim(0.94, 1.0)
    ax.set_xticks(x)
    ax.set_xticklabels(["nearest neighbour\n(k=1)", "random forest", "logistic\nregression"])
    ax.set_ylabel("test accuracy")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper right", frameon=False, fontsize=12, ncol=1, bbox_to_anchor=(1.0, 1.28))
    fig.text(0.04, 0.085, "The y-axis starts at 0.94 so the gaps can be read.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.04, "The model that stores its rows gains most.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "duplicates-inflate-accuracy.svg", "Test accuracy of three models with and without copies across the split",
               "Grouped bars of test accuracy on breast cancer data in which every record appears twice. With a random split of the rows the nearest-neighbour model scores "
               f"{rows['nearest neighbour (k=1)'][0]:.3f}, the random forest {rows['random forest'][0]:.3f}, logistic regression {rows['logistic regression'][0]:.3f}; keeping both copies of a record together they score "
               f"{rows['nearest neighbour (k=1)'][1]:.3f}, {rows['random forest'][1]:.3f} and {rows['logistic regression'][1]:.3f}. The y-axis starts at 0.94.")


def timesplit(p4):
    text = Path(p4).read_text(encoding="utf-8")
    m = re.search(r"^random forest\s+([\d.]+)\s+([\d.]+)\s+(-?[\d.]+)\s+([\d.]+)$", text, flags=re.M)
    r2_rand, r2_time = float(m[1]), float(m[3])
    gdp = macrodata.load_pandas().data["realgdp"].round(1).to_numpy()
    n = len(gdp)
    cut = int(n * 0.75)
    q = np.arange(n).reshape(-1, 1)
    order = np.random.default_rng(0).permutation(n)
    test_r, train_r = np.sort(order[: n - cut]), np.sort(order[n - cut :])
    fig = style.new_figure(7.4, 4.5)
    style.heading(fig, "The same model, two ways of holding out 25%", "A random forest predicting US real GDP from the quarter number alone")
    for k, (px_, title) in enumerate(((0.11, "random quarters held out"), (0.57, "the last quarters held out"))):
        ax = fig.add_axes([px_, 0.2, 0.39, 0.55])
        train, test = (train_r, test_r) if k == 0 else (np.arange(cut), np.arange(cut, n))
        model = RandomForestRegressor(100, random_state=0).fit(q[train], gdp[train])
        ax.scatter(train, gdp[train], s=7, color=GREY, zorder=2)
        ax.scatter(test, gdp[test], s=16, color=AMBER, zorder=4, label="test quarters")
        ax.scatter(test, model.predict(q[test]), s=14, marker="x", color=RED, linewidth=1.2, zorder=5, label="forest's prediction")
        ax.set_title(title, loc="left", fontsize=12, fontweight="bold")
        ax.set_xticks([0, 80, 160])
        ax.set_xticklabels(["1959", "1979", "1999"])
        ax.set_ylim(2000, 14000)
        ax.set_yticks([4000, 8000, 12000])
        ax.set_yticklabels(["4,000", "8,000", "12,000"])
        ax.grid(True, axis="y")
        ax.set_axisbelow(True)
        ax.text(0.04, 0.95, f"R squared {r2_rand if k == 0 else r2_time:.3f}", transform=ax.transAxes, fontsize=12, fontweight="bold", color=INK if k == 0 else RED, va="top")
    fig.text(0.04, 0.095, "Amber dots are held out, red crosses are the forest's predictions for them.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.045, "A forest cannot predict above the largest value it was trained on.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "random-vs-time-split-forest.svg", "A random forest on GDP, tested on random quarters and on the last quarters",
               f"Two scatter plots of US real GDP by quarter from 1959 to 2009. With random quarters held out the random forest's predictions sit on the held-out points, R squared {r2_rand:.3f} (mean of 20 shuffles). "
               f"With the last 25% held out its predictions form a flat line near 9,600, the largest training value, far below the held-out values, R squared {r2_time:.3f}.")


if __name__ == "__main__":
    p2, p3, p4 = sys.argv[1:4]
    which = set(sys.argv[4:]) or {"auc", "duplicates", "time"}
    if "auc" in which:
        auc(p2)
    if "duplicates" in which:
        duplicates(p3)
    if "time" in which:
        timesplit(p4)
