"""Figures of content/ml/01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage.

Needs numpy, matplotlib, scikit-learn and statsmodels. The numbers written on the pictures are read from the captured output of the lesson's programs (pass the
three paths: p1_ladder.out.txt p3_co2.out.txt p4_testsize.out.txt), so the picture and the text are the same run.

    python scripts/figures/ml/m01_02_splits.py p1_ladder.out.txt p3_co2.out.txt p4_testsize.out.txt [leak co2 size]
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.model_selection import TimeSeriesSplit
from statsmodels.datasets import co2
from style import AMBER, AMBER_TEXT, INK, MUTED, RED

OUT = style.ROOT / "content/ml/01-ml-foundations-and-evaluation/02-train-validation-test-splits-and-data-leakage/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"


def leak(p1):
    text = Path(p1).read_text(encoding="utf-8")
    rows = [tuple(float(v) for v in m) for m in re.findall(r"^\s+(\d+)\s+([\d.]+) \+/- ([\d.]+)\s+([\d.]+) \+/- ([\d.]+)$", text, flags=re.M)]
    assert len(rows) == 5
    k = np.array([r[0] for r in rows])
    fig = style.new_figure(7.4, 4.9)
    style.heading(fig, "Choosing pixels first: above 0.6 on pure chance", "60 real digit images, labels shuffled (truth 0.5); 20 draws, 5-fold CV")
    ax = fig.add_axes([0.11, 0.27, 0.85, 0.48])
    ax.axhspan(0.5, 0.5, color=MUTED)
    ax.axhline(0.5, color=MUTED, linewidth=1.4, linestyle=(0, (4, 3)), zorder=2)
    for col, colour, name in ((1, RED, "pixels chosen before the folds"), (3, BLUE, "pixels chosen inside each fold")):
        mean = np.array([r[col] for r in rows])
        sd = np.array([r[col + 1] for r in rows])
        ax.fill_between(k, mean - sd, mean + sd, color=colour, alpha=0.15, linewidth=0, zorder=2)
        ax.plot(k, mean, color=colour, linewidth=2.2, marker="o", markersize=6, label=name, zorder=4)
    ax.text(20, 0.485, "truth: 0.5", ha="right", va="top", fontsize=12, color=MUTED)
    ax.set_xscale("log")
    ax.set_xticks([1, 2, 5, 10, 20])
    ax.set_xticklabels(["1", "2", "5", "10", "20"])
    ax.minorticks_off()
    ax.set_xlabel("pixels kept, k (of 61 that vary)")
    ax.set_ylabel("cross-validated accuracy")
    ax.set_ylim(0.35, 0.85)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper right", frameon=False, fontsize=12)
    fig.text(0.04, 0.115, "Bands are one standard deviation over 20 draws of 60 images.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, f"Even k = 1 leaks: {rows[0][1]:.3f} against {rows[0][3]:.3f} inside the folds.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "selection-leak-real-pixels.svg", "Accuracy on shuffled labels with pixels chosen before and inside cross-validation",
               f"Two lines over k = 1, 2, 5, 10 and 20 kept pixels, for 20 draws of 60 digit images whose labels are shuffled, so the truth is 0.5. Choosing the pixels before the folds gives {rows[0][1]:.3f}, {rows[1][1]:.3f}, {rows[2][1]:.3f}, {rows[3][1]:.3f} and {rows[4][1]:.3f}; "
               f"choosing them inside each fold gives {rows[0][3]:.3f}, {rows[1][3]:.3f}, {rows[2][3]:.3f}, {rows[3][3]:.3f} and {rows[4][3]:.3f}.")


def co2_figure(p3):
    text = Path(p3).read_text(encoding="utf-8")
    shuffled = float(re.search(r"weeks shuffled\s+mean absolute error\s+([\d.]+)", text)[1])
    forward = float(re.search(r"forward-chaining splits \(past -> future\)\s+mean absolute error\s+([\d.]+)", text)[1])
    model_last = float(re.search(r"the model\s+mean absolute error\s+([\d.]+)", text)[1])
    naive = float(re.search(r"the value 52 weeks earlier\s+mean absolute error\s+([\d.]+)", text)[1])
    series = co2.load_pandas().data["co2"].interpolate()
    value = series.to_numpy()
    n = len(value)
    X = np.column_stack([np.arange(n), series.index.isocalendar().week.to_numpy().astype(int)])
    train, test = list(TimeSeriesSplit(5).split(X))[-1]
    pred = HistGradientBoostingRegressor(random_state=0).fit(X[train], value[train]).predict(X[test])
    assert abs(np.abs(pred - value[test]).mean() - model_last) < 0.006, "the figure and the captured output disagree"
    years = 1958.2 + np.arange(n) / 52.18
    fig = style.new_figure(7.4, 5.6)
    style.heading(fig, "A model that cannot see beyond its training range", "Weekly CO2 at Mauna Loa, 1958 to 2001, from week number and week of year")
    ax = fig.add_axes([0.22, 0.56, 0.74, 0.27])
    ax.plot(years[train], value[train], color=GREY, linewidth=1.4, zorder=2)
    ax.plot(years[test], value[test], color=AMBER, linewidth=1.8, zorder=3, label="last test weeks")
    ax.plot(years[test], pred, color=RED, linewidth=1.6, zorder=4, label="model's forecast")
    ax.axhline(value[train].max(), color=MUTED, linewidth=1.2, linestyle=(0, (4, 3)))
    ax.text(1959, value[train].max() + 2, f"largest training value {value[train].max():.1f}", fontsize=12, color=MUTED)
    ax.set_ylabel("ppm")
    ax.set_ylim(310, 380)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="lower right", frameon=False, fontsize=12)
    ax2 = fig.add_axes([0.22, 0.11, 0.74, 0.33])
    names = ["shuffled folds", "forward chaining", "last split", "52 weeks earlier"]
    vals = [shuffled, forward, model_last, naive]
    ax2.barh(range(4), vals, color=[GREY, AMBER, AMBER, BLUE], height=0.65, zorder=3)
    ax2.invert_yaxis()
    for i, v in enumerate(vals):
        ax2.text(v + 0.12, i, f"{v:.2f} ppm", va="center", fontsize=12, color=INK)
    ax2.set_yticks(range(4))
    ax2.set_yticklabels(names, fontsize=12)
    ax2.set_xlim(0, 8.6)
    ax2.set_xlabel("mean absolute error (ppm)")
    ax2.grid(True, axis="x")
    ax2.set_axisbelow(True)
    style.save(fig, OUT / "co2-forecast-beyond-training.svg", "Forecasting CO2 with shuffled folds, forward chaining and a one-year-earlier baseline",
               f"Top: weekly CO2 from 1958 to 2001. In the last forward-chaining split the model, trained on the earlier weeks, predicts a flat line at about {value[train].max():.1f} ppm, its largest training value, while the real values rise to {value[test].max():.1f}. "
               f"Bottom: mean absolute error in ppm of the model on shuffled folds {shuffled}, on forward-chaining splits {forward}, on the last split {model_last}, and of the value 52 weeks earlier on the last split {naive}.")


def size(p4):
    text = Path(p4).read_text(encoding="utf-8")
    rows = [(int(a), float(b), float(c), float(d), float(e), float(f)) for a, b, c, d, e, f in re.findall(r"^\s+(\d+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+) to ([\d.]+)$", text, flags=re.M)]
    assert len(rows) == 4
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "One test accuracy is a draw, and its spread shrinks slowly", "Breast cancer, 400 random splits for each test size")
    ax = fig.add_axes([0.11, 0.27, 0.85, 0.48])
    xs = np.arange(4)
    for i, r in enumerate(rows):
        ax.plot([i, i], [r[4], r[5]], color=AMBER, linewidth=9, solid_capstyle="butt", zorder=3, alpha=0.85)
        ax.scatter([i], [r[1]], color=INK, s=36, zorder=5)
        ax.text(i + 0.16, r[4], f"{r[4]:.3f}", va="center", fontsize=12, color=AMBER_TEXT)
        ax.text(i + 0.16, r[5] - 0.004, f"std {r[2]:.4f}", va="center", fontsize=12, color=INK)
    ax.set_xticks(xs)
    ax.set_xticklabels([f"{r[0]} samples" for r in rows])
    ax.set_xlim(-0.5, 3.9)
    ax.set_ylim(0.88, 1.012)
    ax.set_ylabel("test accuracy")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    fig.text(0.04, 0.115, "Each bar spans the 2.5th to the 97.5th percentile; the dot is the mean.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, f"The std {rows[2][2]:.4f} at 143 samples matches sqrt(p(1-p)/n) = {rows[2][3]:.4f}.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "test-size-spread.svg", "Spread of test accuracy for four test-set sizes on breast cancer data",
               "Intervals from the 2.5th to the 97.5th percentile of test accuracy over 400 random splits: "
               + "; ".join(f"{r[0]} test samples {r[4]:.3f} to {r[5]:.3f} (mean {r[1]:.3f}, standard deviation {r[2]:.4f}, formula {r[3]:.4f})" for r in rows) + ".")


if __name__ == "__main__":
    p1, p3, p4 = sys.argv[1:4]
    which = set(sys.argv[4:]) or {"leak", "co2", "size"}
    if "leak" in which:
        leak(p1)
    if "co2" in which:
        co2_figure(p3)
    if "size" in which:
        size(p4)
