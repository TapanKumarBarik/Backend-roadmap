"""Figures of content/ml/01-ml-foundations-and-evaluation/01-regression-or-classification-and-choosing-a-model-family.

Needs numpy, matplotlib and scikit-learn. The learning-curve and latency figures are drawn from the captured outputs of the lesson's programs (pass
q6_size.out.txt first and q9_latency.out.txt second), so the pictures and the text are the same run; the framing figure is computed here with the code of
the lesson's section 2 program (split with random_state=0).

    python scripts/figures/ml/m01_01_model_family.py q6_size.out.txt q9_latency.out.txt
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from matplotlib.patches import Rectangle
from sklearn.datasets import load_diabetes
from sklearn.linear_model import LinearRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, RULE, SUBTLE, TINT

OUT = style.ROOT / "content/ml/01-ml-foundations-and-evaluation/01-regression-or-classification-and-choosing-a-model-family/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"
GREEN = "#3f7d4e"


def figure_framing():
    data = load_diabetes(scaled=False)
    X, y = data.data, data.target
    Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, random_state=0)
    reg = make_pipeline(StandardScaler(), LinearRegression()).fit(Xa, ya)
    number = reg.predict(Xb)
    high = yb >= 200
    fig = style.new_figure(7.4, 6.2)
    style.heading(fig, "One question, answered as a number or as a yes/no", "111 test patients: truth against the model's number.")
    ax = fig.add_axes([0.12, 0.12, 0.83, 0.70])
    ax.axhspan(200, 360, xmin=0, xmax=1, color=TINT, zorder=0)
    ax.scatter(number[~high], yb[~high], s=26, color=GREY, zorder=3, label="truth below 200")
    ax.scatter(number[high], yb[high], s=30, color=AMBER, edgecolor=AMBER_TEXT, linewidth=0.7, zorder=4, label="truth 200 or more")
    ax.plot([40, 340], [40, 340], color=SUBTLE, linewidth=1.2, zorder=2)
    ax.axhline(200, color=AMBER_TEXT, linewidth=1.6, linestyle="--", zorder=2)
    ax.axvline(200, color=BLUE, linewidth=1.6, linestyle="--", zorder=2)
    ax.text(41, 335, "regression: the miss is the\ndistance to the diagonal", fontsize=12, color=MUTED, va="top")
    ax.text(206, 34, "number cut at 200 = 'yes'", fontsize=12, color=BLUE, va="bottom")
    ax.set_xlim(40, 340)
    ax.set_ylim(30, 345)
    ax.set_xlabel("the model's number (predicted progression)")
    ax.set_ylabel("true progression")
    ax.grid(True, axis="both")
    ax.legend(loc="upper left", bbox_to_anchor=(0.0, 0.84), fontsize=12, frameon=False)
    style.save(fig, OUT / "number-or-yes-no.svg", "A regression number can be cut into a yes/no at any value",
               "A scatter of true progression against the regression model's predicted number for 111 test patients. Patients with truth of 200 or more are amber, others grey. "
               "A diagonal marks a perfect prediction, and a dashed vertical line at a predicted 200 turns the number into a yes/no answer; the line could be placed anywhere.")


def figure_multilabel():
    names = ["even", "five or more", "prime", "is a nine"]
    rows = []
    for digit in range(10):
        rows.append([digit % 2 == 0, digit >= 5, digit in (2, 3, 5, 7), digit == 9])
    fig = style.new_figure(7.4, 6.6)
    style.heading(fig, "Several labels on one row", "Each image of a digit carries 0, 1 or 2 of these four labels.")
    ax = fig.add_axes([0.04, 0.03, 0.92, 0.82])
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis("off")
    x0, cw, ch, top = 14, 17, 7.2, 89
    for j, name in enumerate(names):
        ax.text(x0 + j * cw + cw / 2 - 0.5, top + 4, name.replace(" or more", "\nor more").replace("is a nine", "is a\nnine"), ha="center", va="bottom", fontsize=12, color=INK, linespacing=1.1)
    ax.text(x0 + 4 * cw + 3, top + 4, "labels\non the row", ha="center", va="bottom", fontsize=12, color=INK)
    for digit, row in enumerate(rows):
        y0 = top - (digit + 1) * ch
        ax.text(x0 - 3, y0 + ch / 2 - 0.4, f"digit {digit}", ha="right", va="center", fontsize=12, color=MUTED)
        for j, on in enumerate(row):
            ax.add_patch(Rectangle((x0 + j * cw, y0 + 0.5), cw - 1.2, ch - 1.0, facecolor=AMBER if on else PAPER, edgecolor=CARD_EDGE, linewidth=1.0, zorder=3))
        ax.text(x0 + 4 * cw + 3, y0 + ch / 2 - 0.4, str(sum(row)), ha="center", va="center", fontsize=12, color=INK, fontweight="bold")
    ax.text(0, 7, "Digit 1 has none of the four labels. A single-label model must pick one class;\nhere a row may have none, one or several, and each label is its own yes/no.", fontsize=12, color=MUTED, va="top")
    style.save(fig, OUT / "labels-per-row.svg", "In multilabel classification a row can have no label, one or several",
               "A grid of the ten digits against four yes/no labels: even, five or more, prime and is a nine. Filled cells mark the labels a digit carries. Digit 1 has none, "
               "digits 0, 3 and 4 have one, and digits 2, 5, 6, 7, 8 and 9 have two. The right-hand column shows the number of labels on each row.")


def parse_curves(path):
    """Rows of the learning-curve table: size and four accuracies."""
    rows = []
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        m = re.match(r"\s*(\d+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*$", line)
        if m:
            rows.append([int(m.group(1))] + [float(m.group(k)) for k in range(2, 6)])
    return rows


def figure_curves(path):
    rows = parse_curves(path)
    assert len(rows) == 6, rows
    sizes = [r[0] for r in rows]
    names = ["logistic regression", "k-nearest neighbours", "random forest", "gradient boosting"]
    colors = [BLUE, GREEN, AMBER_TEXT, RED]
    fig = style.new_figure(7.4, 5.8)
    style.heading(fig, "How much data does each family need?", "Digits, 10 classes; accuracy on 450 test images, mean of 5 draws.")
    ax = fig.add_axes([0.12, 0.13, 0.83, 0.67])
    for k, (name, color) in enumerate(zip(names, colors)):
        ax.plot(sizes, [r[k + 1] for r in rows], color=color, linewidth=2.2, marker="o", markersize=5, label=name)
    ax.set_xscale("log")
    ax.set_xticks(sizes, [str(s) for s in sizes])
    ax.minorticks_off()
    ax.set_ylim(0.6, 1.0)
    ax.set_xlabel("training images (log scale)")
    ax.set_ylabel("test accuracy")
    ax.grid(True, axis="y")
    ax.legend(loc="lower right", fontsize=12, frameon=False)
    style.save(fig, OUT / "learning-curves-by-family.svg", "With 50 images logistic regression leads; with 1,347 neighbours lead",
               "Four lines of test accuracy against the number of training images on a log scale from 50 to 1,347. At 50 images logistic regression scores 0.788 and gradient boosting 0.672. "
               "The lines come together as data grows; at 1,347 images k-nearest neighbours scores 0.987, random forest and gradient boosting 0.973 and logistic regression 0.969.")


def parse_latency(path):
    rows = []
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        m = re.match(r"(.+?)\s+([\d.]+)\s+(\d+)x\s*$", line)
        if m:
            rows.append((m.group(1).strip(), float(m.group(2)), int(m.group(3))))
    return rows


def figure_latency(path):
    rows = parse_latency(path)
    assert len(rows) == 5, rows
    fig = style.new_figure(7.4, 5.6)
    style.heading(fig, "Accuracy against the time to answer", "Digits; time as a multiple of the fastest model (rounded), log scale.")
    ax = fig.add_axes([0.12, 0.13, 0.83, 0.67])
    short = {"decision tree, depth 8": "tree, depth 8", "logistic regression": "logistic\nregression", "k-nearest neighbours": "k-nearest\nneighbours",
             "gradient boosting": "gradient\nboosting", "random forest (200 trees)": "random forest\n(200 trees)"}
    offsets = {"decision tree, depth 8": (8, 0), "logistic regression": (8, -14), "k-nearest neighbours": (-98, -2), "gradient boosting": (-22, -34), "random forest (200 trees)": (-52, 26)}
    for name, acc, ratio in rows:
        ax.scatter([ratio], [acc], s=70, color=BLUE, zorder=3)
        ax.annotate(short[name], (ratio, acc), xytext=offsets[name], textcoords="offset points", fontsize=12, color=INK, va="center")
    ax.set_xscale("log")
    ax.set_xlim(0.6, 1000)
    ax.set_ylim(0.80, 1.02)
    ax.set_xticks([1, 10, 100, 1000], ["1x", "10x", "100x", "1000x"])
    ax.minorticks_off()
    ax.set_xlabel("time to answer 450 images, as a multiple of the fastest")
    ax.set_ylabel("test accuracy")
    ax.grid(True, axis="both")
    style.save(fig, OUT / "accuracy-against-latency.svg", "The most accurate models took 100 to 200 times as long to answer as the fastest",
               "A scatter of test accuracy against the time to answer 450 digit images, as a multiple of the fastest model on a log axis. A depth-8 tree is fastest at 0.831; logistic regression "
               "is 2 times slower at 0.969; k-nearest neighbours is about 100 times at 0.987; a random forest and gradient boosting are about 200 times at 0.987 and 0.973.")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    figure_framing()
    figure_multilabel()
    figure_curves(sys.argv[1])
    figure_latency(sys.argv[2])
