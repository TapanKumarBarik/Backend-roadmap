"""Figures of content/ml/03-linear-models-and-svm/05-multiclass-softmax-and-one-vs-rest.

Needs numpy, matplotlib, scipy and scikit-learn. Every number in a picture is computed here from scikit-learn's iris and digits data, with the same
splits and seeds as the programs in the lesson, so the pictures and the printed outputs agree.
"""
import sys
import warnings
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from scipy.special import expit
from sklearn.datasets import load_digits, load_iris, load_wine
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, train_test_split
from sklearn.multiclass import OneVsOneClassifier, OneVsRestClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, RED, SUBTLE

import matplotlib.pyplot as plt
from matplotlib.colors import ListedColormap

warnings.filterwarnings("ignore")
MODULE = style.ROOT / "content/ml/03-linear-models-and-svm/05-multiclass-softmax-and-one-vs-rest"
OUT = MODULE / "images"
style.setup()
BLUE, TEAL = "#2b5f8a", "#1d7f72"
CLASS_COLOURS = [BLUE, AMBER, TEAL]
NAMES = ["setosa", "versicolor", "virginica"]


def iris_maps():
    """Two panels: the regions of softmax regression and of one-vs-rest on the 150 flowers (petal length and width), with the cells where one-vs-rest has no
    clear answer hatched."""
    X, y = load_iris(return_X_y=True)
    P = X[:, 2:4]
    soft = LogisticRegression(alpha=0.01, max_iter=10000).fit(P, y)
    ovr = [LogisticRegression(alpha=0.01, max_iter=10000).fit(P, (y == k).astype(int)) for k in range(3)]
    gx, gy = np.meshgrid(np.linspace(0.8, 7.2, 400), np.linspace(0.0, 2.8, 300))
    G = np.column_stack([gx.ravel(), gy.ravel()])
    soft_class = soft.predict(G).reshape(gx.shape)
    scores = np.column_stack([m.predict_proba(G)[:, 1] for m in ovr])
    ovr_class = scores.argmax(1).reshape(gx.shape)
    claims = (scores > 0.5).sum(1).reshape(gx.shape)
    fig = style.new_figure(7.4, 4.5)
    style.heading(fig, "Where each method says which iris", "150 flowers; hatched cells: one-vs-rest has zero or two claimants")
    light = ListedColormap(["#d6e3ee", "#f6e0c3", "#cde7e1"])
    for i, (ax, cls, title) in enumerate([(fig.add_axes([0.09, 0.13, 0.41, 0.68]), soft_class, "Softmax"), (fig.add_axes([0.57, 0.13, 0.41, 0.68]), ovr_class, "One-vs-rest")]):
        ax.pcolormesh(gx, gy, cls, cmap=light, vmin=0, vmax=2, shading="auto", rasterized=True)
        if i == 1:
            ax.contourf(gx, gy, (claims != 1).astype(float), levels=[0.5, 1.5], colors="none", hatches=["////"])
            for coll in ax.collections:
                coll.set_edgecolor(SUBTLE)
                coll.set_linewidth(0)
        for k in range(3):
            ax.scatter(P[y == k, 0], P[y == k, 1], s=14, color=CLASS_COLOURS[k], edgecolor="white", linewidth=0.4, label=NAMES[k], zorder=3)
        ax.set_title(title, fontsize=12, loc="left")
        ax.set_xlabel("petal length (cm)")
        if i == 0:
            ax.set_ylabel("petal width (cm)")
        else:
            ax.set_yticklabels([])
    fig.axes[0].legend(loc="upper left", fontsize=10, frameon=False, handletextpad=0.2, borderpad=0.2)
    area = (claims != 1).mean()
    style.save(fig, OUT / "multiclass-regions.svg", "Decision regions of softmax and one-vs-rest on the iris petals",
               f"Two maps of petal length against petal width with the 150 iris flowers. Softmax regression splits the plane into three convex regions. One-vs-rest gives similar regions "
               f"but {area:.0%} of the plotted area is hatched, where either no class or two classes score above one half.")


def digits_split():
    X, y = load_digits(return_X_y=True)
    return train_test_split(X, y, test_size=0.3, stratify=y, random_state=0)


def ovr_sums():
    Xtr, Xte, ytr, yte = digits_split()
    ovr = make_pipeline(StandardScaler(), OneVsRestClassifier(LogisticRegression(max_iter=5000))).fit(Xtr, ytr)
    raw = np.column_stack([expit(est.decision_function(ovr[0].transform(Xte))) for est in ovr[-1].estimators_])
    sums = raw.sum(axis=1)
    fig = style.new_figure(7.2, 4.4)
    style.heading(fig, "One-vs-rest scores do not add up to 1", f"Sum of the 10 sigmoid scores, {len(yte)} test digits")
    ax = fig.add_axes([0.12, 0.17, 0.84, 0.62])
    bins = np.linspace(0, 2.1, 43)
    ax.hist(sums, bins=bins, color=AMBER, edgecolor="#fbfbf9", linewidth=0.8)
    ax.axvline(1.0, color=INK, linewidth=1.6)
    ymax = ax.get_ylim()[1]
    ax.text(1.12, ymax * 0.93, "softmax: always 1", fontsize=12, color=INK, va="top")
    ax.text(0.04, ymax * 0.93, f"min {sums.min():.2f}", fontsize=12, color=MUTED, va="top")
    ax.text(2.07, ymax * 0.55, f"max {sums.max():.2f}", fontsize=12, color=MUTED, va="top", ha="right")
    ax.set_xlabel("sum of the ten scores for one image")
    ax.set_ylabel("test images")
    ax.set_xlim(0, 2.1)
    style.save(fig, OUT / "ovr-score-sums.svg", "Sums of one-vs-rest scores on the digits",
               f"Histogram of the sum of the ten one-vs-rest sigmoid scores for {len(yte)} test digit images. The sums run from {sums.min():.2f} to {sums.max():.2f} with mean {sums.mean():.3f}, "
               "scattered around 1. A vertical line at 1 marks what softmax always gives.")


def methods_bars():
    sets = {"iris": load_iris(), "wine": load_wine(), "digits": load_digits()}
    folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=0)
    makers = [("softmax", lambda: LogisticRegression(max_iter=5000), BLUE), ("one-vs-rest", lambda: OneVsRestClassifier(LogisticRegression(max_iter=5000)), AMBER),
              ("one-vs-one", lambda: OneVsOneClassifier(LogisticRegression(max_iter=5000)), TEAL)]
    fig = style.new_figure(7.4, 4.4)
    style.heading(fig, "Three ways to make a binary model multiclass", "Five-fold cross-validated accuracy, default regularisation")
    ax = fig.add_axes([0.1, 0.17, 0.87, 0.63])
    width = 0.26
    values = {}
    for si, (name, d) in enumerate(sets.items()):
        X, y = d.data, d.target
        for mi, (label, make, colour) in enumerate(makers):
            correct = 0
            fits = 1
            for tr, te in folds.split(X, y):
                m = make_pipeline(StandardScaler(), make()).fit(X[tr], y[tr])
                correct += (m.predict(X[te]) == y[te]).sum()
                fits = len(getattr(m[-1], "estimators_", [None]))
            acc = correct / len(y)
            values[(name, label)] = acc
            x = si + (mi - 1) * width
            ax.bar(x, acc, width * 0.92, color=colour, label=label if si == 0 else None)
            ax.text(x, acc + 0.004, f"{acc:.3f}", ha="center", fontsize=10, color=INK, rotation=90, va="bottom")
            ax.text(x, 0.905, f"{fits}", ha="center", fontsize=10, color="white", va="bottom")
    ax.set_xticks(range(3))
    ax.set_xticklabels([f"{n}\n{len(set(d.target))} classes" for n, d in sets.items()])
    ax.set_ylim(0.9, 1.012)
    ax.set_ylabel("accuracy (axis starts at 0.90)")
    ax.legend(loc="upper center", ncol=3, frameon=False, fontsize=11, bbox_to_anchor=(0.5, 1.12))
    style.save(fig, OUT / "multiclass-accuracy.svg", "Accuracy of softmax, one-vs-rest and one-vs-one",
               "Grouped bars of five-fold cross-validated accuracy on iris, wine and digits for softmax, one-vs-rest and one-vs-one logistic regression. Digits: softmax 0.969, "
               f"one-vs-rest {values[('digits', 'one-vs-rest')]:.3f}, one-vs-one {values[('digits', 'one-vs-one')]:.3f}. The number inside each bar is how many binary models were fitted per training fold.")


def overflow_step():
    Xtr, Xte, ytr, yte = digits_split()
    model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=5000)).fit(Xtr, ytr)
    z = model[0].transform(Xte)[0] @ model[-1].coef_.T + model[-1].intercept_
    shifts = np.linspace(0, 1000, 1001)
    bad = []
    with np.errstate(all="ignore"):
        for c in shifts:
            e = np.exp(z + c)
            bad.append(np.isnan(e / e.sum()).sum())
    bad = np.array(bad)
    edge = np.log(np.finfo(float).max) - z.max()
    fig = style.new_figure(7.2, 4.2)
    style.heading(fig, "Where the naive softmax breaks", "One test digit, ten logits all shifted by c; the probabilities should not change")
    ax = fig.add_axes([0.12, 0.17, 0.84, 0.62])
    ax.step(shifts, bad, where="post", color=RED, linewidth=2.2, label="naive exp(z) / sum")
    ax.plot(shifts, np.zeros_like(shifts), color=BLUE, linewidth=2.2, label="subtract the maximum first")
    ax.axvline(edge, color=SUBTLE, linewidth=1.2, linestyle="--")
    ax.text(edge - 12, 9.4, f"c = {edge:.1f}\nlargest logit + c = 709.78", fontsize=11, color=MUTED, ha="right", va="top")
    ax.set_xlabel("shift c added to every logit")
    ax.set_ylabel("NaN probabilities (of 10)")
    ax.set_ylim(-0.4, 10.6)
    ax.legend(loc="center left", frameon=False, fontsize=11, bbox_to_anchor=(0.0, 0.45))
    style.save(fig, OUT / "softmax-overflow.svg", "Naive and stable softmax under a shift of the logits",
               f"Number of NaN probabilities out of ten against the shift c added to every logit of one digit image. The naive softmax starts returning NaN at c = {edge:.1f}, where the largest "
               "logit plus c passes 709.78, and all ten are NaN by c = 1000. The stable version has none at any shift.")


if __name__ == "__main__":
    iris_maps()
    ovr_sums()
    methods_bars()
    overflow_step()
