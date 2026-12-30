"""Figures of content/ml/01-ml-foundations-and-evaluation/00-your-first-model-in-20-minutes.

Needs numpy, matplotlib and scikit-learn. The numbers are computed here with the same code as the lesson's programs and checked against two of their
captured outputs (pass p5_hyperparameter.out.txt first and p9_spread.out.txt second), so the pictures and the text are the same run.

    python scripts/figures/ml/m01_00_first_model.py p5_hyperparameter.out.txt p9_spread.out.txt
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch, Rectangle
from sklearn.datasets import load_diabetes
from sklearn.dummy import DummyRegressor
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeRegressor
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, RULE, SUBTLE, TINT

OUT = style.ROOT / "content/ml/01-ml-foundations-and-evaluation/00-your-first-model-in-20-minutes/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"

data = load_diabetes(scaled=False)
X, y = data.data[:, [2]], data.target
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=0)


def box(ax, x, y0, w, h, text, fill=PAPER, edge=SUBTLE, size=12, color=INK, weight="normal"):
    ax.add_patch(FancyBboxPatch((x, y0), w, h, boxstyle="round,pad=0,rounding_size=1.6", facecolor=fill, edgecolor=edge, linewidth=1.4, zorder=3))
    ax.text(x + w / 2, y0 + h / 2, text, ha="center", va="center", fontsize=size, color=color, fontweight=weight, zorder=4, linespacing=1.3)


def arrow(ax, x0, y0, x1, y1, color=MUTED):
    ax.add_patch(FancyArrowPatch((x0, y0), (x1, y1), arrowstyle="-|>", mutation_scale=14, linewidth=1.6, color=color, zorder=2, shrinkA=0, shrinkB=0))


def canvas(fig, rect):
    ax = fig.add_axes(rect)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis("off")
    return ax


def figure_words():
    """The four words on one picture: a table with a feature column and a label column, a model with parameters, and one hyperparameter."""
    fig = style.new_figure(7.4, 6.6)
    style.heading(fig, "Four words, one example", "A table goes in; a model with learned numbers comes out.")
    ax = canvas(fig, [0.04, 0.03, 0.92, 0.85])
    ax.text(0, 99, "The table (real patients)", fontsize=13, fontweight="bold", color=INK, va="top")
    rows = [(59, 32.1, 101, 151), (48, 21.6, 87, 75), (72, 30.5, 93, 141), (24, 25.3, 84, 206)]
    heads = ["age", "bmi", "bp", "progression"]
    xs = [0, 19, 38, 57]
    widths = [17, 17, 17, 30]
    for i, (h, x0, w) in enumerate(zip(heads, xs, widths)):
        fill = AMBER if i == 3 else (TINT if i == 1 else PAPER)
        ax.add_patch(Rectangle((x0, 78), w, 9, facecolor=fill, edgecolor=SUBTLE, linewidth=1.2, zorder=3))
        ax.text(x0 + w / 2, 82.5, h, ha="center", va="center", fontsize=12, fontweight="bold", zorder=4)
        for r, row in enumerate(rows):
            yy = 69 - r * 9
            ax.add_patch(Rectangle((x0, yy), w, 9, facecolor=AMBER if i == 3 else (TINT if i == 1 else PAPER), alpha=0.55 if i in (1, 3) else 1.0,
                                   edgecolor=CARD_EDGE, linewidth=1.0, zorder=3))
            ax.text(x0 + w / 2, yy + 4.5, f"{row[i]:g}", ha="center", va="center", fontsize=12, color=INK, zorder=4)
    ax.text(27.5, 40.5, "feature: what we know", ha="center", va="top", fontsize=12, color=BLUE)
    ax.text(72, 40.5, "label: what we predict", ha="center", va="top", fontsize=12, color=AMBER_TEXT)
    arrow(ax, 27.5, 40, 27.5, 31, color=BLUE)
    arrow(ax, 72, 40, 72, 31, color=AMBER_TEXT)
    box(ax, 0, 6, 62, 24, "model: a decision tree\nparameters (the fit finds them):\n3 cut points, 4 leaf answers", fill=PAPER, edge=BLUE, size=12)
    box(ax, 68, 6, 32, 24, "hyperparameter\n(you choose it):\nmax_depth = 2", fill=TINT, edge=AMBER, size=12)
    style.save(fig, OUT / "four-words.svg", "Feature, label, parameter and hyperparameter on one example",
               "A table of four real patients with the columns age, bmi, bp and progression. The bmi column is marked as a feature, what we know; the progression column is marked "
               "as the label, what we predict. Below, a decision tree model is marked with its parameters, which the fit finds (3 cut points and 4 leaf answers), "
               "and the setting max_depth equals 2, which the person chooses before the fit.")


def figure_scatter():
    """The baseline and the tree on the data: train points grey, test points amber, the mean as a flat line and the tree as steps."""
    baseline = DummyRegressor().fit(X_train, y_train)
    tree = DecisionTreeRegressor(max_depth=2, random_state=0).fit(X_train, y_train)
    fig = style.new_figure(7.4, 5.6)
    style.heading(fig, "Baseline and first model on the same patients", "Train rows grey, test rows amber.")
    ax = fig.add_axes([0.11, 0.13, 0.85, 0.68])
    ax.scatter(X_train.ravel(), y_train, s=16, color=GREY, zorder=2, label="train rows (331)")
    ax.scatter(X_test.ravel(), y_test, s=22, color=AMBER, edgecolor=AMBER_TEXT, linewidth=0.6, zorder=3, label="test rows (111)")
    grid = np.linspace(X.min(), X.max(), 400).reshape(-1, 1)
    ax.plot(grid.ravel(), baseline.predict(grid), color=RED, linewidth=2.2, zorder=4, label="baseline: always the mean (151.9)")
    ax.plot(grid.ravel(), tree.predict(grid), color=BLUE, linewidth=2.4, zorder=5, label="tree, depth 2")
    ax.set_xlabel("body mass index (bmi)")
    ax.set_ylabel("progression one year later")
    ax.grid(True, axis="y")
    ax.set_ylim(0, 470)
    ax.legend(loc="upper left", fontsize=12, frameon=False, ncol=2)
    style.save(fig, OUT / "baseline-and-tree.svg", "A flat baseline and a four-step tree on 442 patients",
               "A scatter of progression against body mass index for 442 diabetes patients, train rows grey and test rows amber. A flat red line at 151.9 is the baseline that always "
               "answers with the average label. A blue staircase with four steps is the depth-2 decision tree: about 109 below a bmi of 25.65, 160 up to 27.75, 202 up to 33.15 and 267 above.")


def parse_depth_table(path):
    """Read max_depth, fit miss, validation miss from the captured output of the hyperparameter program."""
    rows = {}
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        m = re.match(r"\s*(\d)\s+([\d.]+)\s+([\d.]+) \+/- ([\d.]+)", line)
        if m:
            rows[int(m.group(1))] = (float(m.group(2)), float(m.group(3)), float(m.group(4)))
    return rows


def figure_depth(path):
    fit_val = {}
    for depth in range(1, 9):
        f, v = [], []
        for seed in range(20):
            Xa, Xb, ya, yb = train_test_split(X_train, y_train, test_size=0.25, random_state=seed)
            model = DecisionTreeRegressor(max_depth=depth, random_state=0).fit(Xa, ya)
            f.append(mean_absolute_error(ya, model.predict(Xa)))
            v.append(mean_absolute_error(yb, model.predict(Xb)))
        fit_val[depth] = (np.mean(f), np.mean(v), np.std(v))
    captured = parse_depth_table(path)
    for depth, (f, v, s) in captured.items():
        assert abs(round(fit_val[depth][0], 1) - f) < 1e-9 and abs(round(fit_val[depth][1], 1) - v) < 1e-9, (depth, fit_val[depth], f, v)
    depths = list(range(1, 9))
    fig = style.new_figure(7.4, 5.4)
    style.heading(fig, "What the depth does to the miss", "Average miss in label units; smaller is better.")
    ax = fig.add_axes([0.11, 0.14, 0.85, 0.66])
    ax.plot(depths, [fit_val[d][0] for d in depths], color=GREY, linewidth=2.4, marker="o", label="rows the tree was fitted on")
    ax.plot(depths, [fit_val[d][1] for d in depths], color=BLUE, linewidth=2.4, marker="o", label="validation rows (mean of 20 splits)")
    ax.axvline(3, color=AMBER, linewidth=1.8, linestyle="--")
    ax.text(3.1, 61, "chosen: depth 3", fontsize=12, color=AMBER_TEXT, va="top")
    ax.set_xlabel("max_depth (a hyperparameter)")
    ax.set_ylabel("average miss")
    ax.set_ylim(28, 62)
    ax.grid(True, axis="y")
    ax.legend(loc="lower left", fontsize=12, frameon=False)
    style.save(fig, OUT / "depth-fit-versus-validation.svg", "Deeper trees fit their own rows better and validation rows worse after depth 3",
               "Two lines against max_depth from 1 to 8. The miss on the rows the tree was fitted on falls steadily from 53.1 to 33.3. The miss on validation rows, averaged over 20 splits, "
               "falls from 57.1 to its lowest value of 53.1 at depth 3 and then rises to 56.2 at depth 8. A dashed line marks depth 3 as the chosen value.")


def figure_spread(path):
    base, tree = [], []
    for seed in range(30):
        Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, random_state=seed)
        base.append(mean_absolute_error(yb, DummyRegressor().fit(Xa, ya).predict(Xb)))
        tree.append(mean_absolute_error(yb, DecisionTreeRegressor(max_depth=2, random_state=0).fit(Xa, ya).predict(Xb)))
    text = Path(path).read_text(encoding="utf-8")
    assert f"mean {np.mean(base):.1f}" in text and f"mean {np.mean(tree):.1f}" in text
    fig = style.new_figure(7.4, 5.6)
    style.heading(fig, "Thirty splits, thirty answers", "Each pair of dots is one random split into train and test rows.")
    ax = fig.add_axes([0.11, 0.13, 0.85, 0.68])
    for seed in range(30):
        ax.plot([0, 1], [base[seed], tree[seed]], color=GREY if seed else AMBER_TEXT, linewidth=1.0 if seed else 2.4, zorder=2 if seed else 4)
    ax.scatter([0] * 30, base, s=26, color=RED, zorder=3)
    ax.scatter([1] * 30, tree, s=26, color=BLUE, zorder=3)
    ax.scatter([0, 1], [base[0], tree[0]], s=60, color=AMBER, edgecolor=AMBER_TEXT, zorder=5)
    ax.text(1.04, tree[0], "the split\nused in the lesson", fontsize=12, color=AMBER_TEXT, va="center")
    ax.set_xlim(-0.25, 1.55)
    ax.set_xticks([0, 1], ["baseline (the mean)", "tree, depth 2"])
    ax.set_ylabel("average miss on the test rows")
    ax.grid(True, axis="y")
    style.save(fig, OUT / "thirty-splits.svg", "On every one of 30 splits the tree misses by less than the baseline, but by very different amounts",
               "Thirty pairs of dots joined by lines: the baseline's test miss on the left and the depth-2 tree's on the right, one pair per random split. Every line slopes down, so the tree wins on all 30, "
               "but the drop ranges from 3.8 to 18.8 points. The split used in the lesson is drawn in amber and is the one with the smallest gain.")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    figure_words()
    figure_scatter()
    figure_depth(sys.argv[1])
    figure_spread(sys.argv[2])
