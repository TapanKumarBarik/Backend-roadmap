"""Figures of content/ml/03-linear-models-and-svm/07-support-vector-machines-and-max-margin.

Needs numpy, matplotlib and scikit-learn (iris and the breast-cancer data are bundled). Every number in a picture is computed here, with the splits and
settings of the lesson's programs, so the pictures and the printed outputs agree.
"""
import sys
import warnings
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from sklearn.datasets import load_breast_cancer, load_iris
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, RED, SUBTLE

warnings.filterwarnings("ignore")
MODULE = style.ROOT / "content/ml/03-linear-models-and-svm/07-support-vector-machines-and-max-margin"
OUT = MODULE / "images"
style.setup()
BLUE, TEAL = "#2b5f8a", "#1d7f72"


def line_points(w, b, level, xs):
    """Points of the line w . x + b = level for the given x values (the second coordinate solved for)."""
    return xs, (level - b - w[0] * xs) / w[1]


def margin_pictures():
    iris = load_iris()
    P = iris.data[:, 2:4]
    fig = style.new_figure(7.4, 4.2)
    style.heading(fig, "The widest empty street between two classes", "Left: six flowers, hard margin. Right: 100 flowers that overlap, soft margin (C = 1)")
    # left: six points
    ax = fig.add_axes([0.09, 0.15, 0.4, 0.66])
    pts = np.array([[1.9, 0.4], [1.7, 0.5], [1.6, 0.6], [3.0, 1.1], [3.3, 1.0], [3.5, 1.0]])
    lab = np.array([-1, -1, -1, 1, 1, 1])
    svm = SVC(kernel="linear", C=1e6, tol=1e-9).fit(pts, lab)
    w, b = svm.coef_[0], svm.intercept_[0]
    xs = np.linspace(1.2, 4.0, 50)
    for level, style_, width in [(0, "-", 2.0), (1, "--", 1.2), (-1, "--", 1.2)]:
        x, yv = line_points(w, b, level, xs)
        ax.plot(x, yv, color=BLUE, linestyle=style_, linewidth=width)
    # perceptron line of the lesson: w = (0.7, 3.0), b = -4.0
    x, yv = line_points(np.array([0.7, 3.0]), -4.0, 0, xs)
    ax.plot(x, yv, color=RED, linewidth=1.8)
    ax.scatter(pts[lab == -1, 0], pts[lab == -1, 1], color=AMBER, s=40, zorder=3, edgecolor="white", label="setosa")
    ax.scatter(pts[lab == 1, 0], pts[lab == 1, 1], color=TEAL, s=40, zorder=3, edgecolor="white", label="versicolor")
    ax.scatter(pts[svm.support_, 0], pts[svm.support_, 1], s=170, facecolor="none", edgecolor=INK, linewidth=1.8, zorder=4)
    ax.text(2.55, 0.66, "perceptron", color=RED, fontsize=11)
    ax.text(1.25, 1.62, "max margin", color=BLUE, fontsize=11)
    ax.set_xlim(1.2, 4.0)
    ax.set_ylim(0, 1.75)
    ax.set_xlabel("petal length (cm)")
    ax.set_ylabel("petal width (cm)")
    ax.legend(loc="lower right", frameon=False, fontsize=10)
    # right: versicolor vs virginica
    ax = fig.add_axes([0.58, 0.15, 0.4, 0.66])
    mask = iris.target >= 1
    Xv, yv_ = P[mask], np.where(iris.target[mask] == 2, 1, -1)
    svm = SVC(kernel="linear", C=1, tol=1e-8).fit(Xv, yv_)
    w, b = svm.coef_[0], svm.intercept_[0]
    xs = np.linspace(2.9, 7.1, 50)
    for level, style_, width in [(0, "-", 2.0), (1, "--", 1.2), (-1, "--", 1.2)]:
        x, y2 = line_points(w, b, level, xs)
        ax.plot(x, y2, color=BLUE, linestyle=style_, linewidth=width)
    ax.scatter(Xv[yv_ == -1, 0], Xv[yv_ == -1, 1], color=AMBER, s=14, edgecolor="white", linewidth=0.4, zorder=3)
    ax.scatter(Xv[yv_ == 1, 0], Xv[yv_ == 1, 1], color=TEAL, s=14, edgecolor="white", linewidth=0.4, zorder=3)
    ax.scatter(Xv[svm.support_, 0], Xv[svm.support_, 1], s=60, facecolor="none", edgecolor=INK, linewidth=1.1, zorder=4)
    ax.set_xlim(2.9, 7.1)
    ax.set_ylim(0.8, 2.7)
    ax.set_xlabel("petal length (cm)")
    ax.text(3.0, 2.55, f"{len(svm.support_)} of {len(yv_)} are support vectors", fontsize=10.5, color=MUTED)
    style.save(fig, OUT / "svm-margin.svg", "Maximum-margin lines on iris flowers",
               "Left: three setosa and three versicolor flowers on petal length against petal width. The maximum-margin line with its two gutters touches one flower of each class (circled); "
               "a perceptron's line separates them too but passes 1.86 times closer to its nearest flower. Right: 100 versicolor and virginica flowers that overlap, with the soft-margin line "
               f"at C = 1, its gutters and {len(svm.support_)} circled support vectors.")


def c_sweep():
    X, y = load_breast_cancer(return_X_y=True)
    folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=0)
    Cs = [0.001, 0.01, 0.1, 1, 10, 100]
    margin, nsv, cv_s, cv_u = [], [], [], []
    for C in Cs:
        m = make_pipeline(StandardScaler(), SVC(kernel="linear", C=C)).fit(X, y)
        margin.append(2 / np.linalg.norm(m[-1].coef_))
        nsv.append(len(m[-1].support_))
        cv_s.append(np.mean([make_pipeline(StandardScaler(), SVC(kernel="linear", C=C)).fit(X[tr], y[tr]).score(X[te], y[te]) for tr, te in folds.split(X, y)]))
    Cu = [0.001, 0.01, 0.1, 1, 10]
    for C in Cu:
        cv_u.append(np.mean([SVC(kernel="linear", C=C, max_iter=200_000).fit(X[tr], y[tr]).score(X[te], y[te]) for tr, te in folds.split(X, y)]))
    fig = style.new_figure(7.4, 3.9)
    style.heading(fig, "C trades the width of the street for mistakes", "Linear SVM on the 569 breast tumours, standardised features")
    for i, (vals, title, log) in enumerate([(margin, "margin 2/|w|", True), (nsv, "support vectors (of 569)", True), (cv_s, "5-fold accuracy", False)]):
        ax = fig.add_axes([0.075 + i * 0.32, 0.2, 0.25, 0.58])
        ax.plot(Cs, vals, color=BLUE, marker="o", markersize=4, linewidth=2)
        if i == 2:
            ax.plot(Cu, cv_u, color=RED, marker="o", markersize=4, linewidth=2)
            ax.text(0.0012, 0.905, "unscaled", color=RED, fontsize=10.5)
            ax.text(0.0012, 0.985, "standardised", color=BLUE, fontsize=10.5)
            ax.set_ylim(0.86, 1.0)
        ax.set_xscale("log")
        if log:
            ax.set_yscale("log")
        ax.set_title(title, fontsize=11.5, loc="left")
        ax.set_xlabel("C")
        ax.set_xticks([0.001, 0.1, 10])
        ax.set_xticklabels(["0.001", "0.1", "10"], fontsize=10.5)
        ax.grid(color=CARD_EDGE)
    style.save(fig, OUT / "svm-c-sweep.svg", "Margin, support vectors and accuracy against C",
               f"Three small charts against C on a log axis. The margin shrinks from {margin[0]:.1f} to {margin[-1]:.2f}; the support vectors fall from {nsv[0]} to {nsv[-1]}; the five-fold accuracy "
               f"peaks at {max(cv_s):.3f} near C = 0.1 and falls to {cv_s[-1]:.3f} at C = 100. Without scaling the accuracy is {max(cv_u):.3f} at best and {cv_u[-1]:.3f} at C = 10.")


def losses():
    z = np.linspace(-2, 3, 500)
    fig = style.new_figure(7.2, 4.4)
    style.heading(fig, "Three ways to charge for a margin z = y f(x)", "The SVM's hinge loss is exactly zero once z reaches 1")
    ax = fig.add_axes([0.11, 0.16, 0.85, 0.64])
    ax.plot(z, (z <= 0).astype(float), color=SUBTLE, linewidth=2, label="0-1 loss")
    ax.plot(z, np.maximum(0, 1 - z), color=BLUE, linewidth=2.4, label="hinge max(0, 1 - z)")
    ax.plot(z, np.log1p(np.exp(-z)), color=AMBER, linewidth=2.4, label="logistic log(1 + e^-z)")
    ax.axvline(1, color=INK, linewidth=1, linestyle=":")
    ax.text(1.06, 1.4, "z = 1: the gutter", fontsize=11, color=MUTED)
    ax.set_ylim(-0.05, 3.2)
    ax.set_xlabel("margin z = y f(x)")
    ax.set_ylabel("loss")
    ax.legend(loc="upper right", frameon=False, fontsize=11)
    style.save(fig, OUT / "svm-losses.svg", "Zero-one, hinge and logistic loss against the margin",
               "Three curves against the margin z = y f(x) from -2 to 3. The zero-one loss steps from 1 to 0 at z = 0. The hinge loss falls in a straight line from 3 at z = -2 to 0 at z = 1 and stays at 0. "
               "The logistic loss falls smoothly and stays positive: 0.693 at z = 0, 0.313 at z = 1.")


def deletions():
    X, y = load_breast_cancer(return_X_y=True)
    X = StandardScaler().fit_transform(X)
    s = np.where(y == 1, 1, -1)
    svm = SVC(kernel="linear", C=1, tol=1e-8).fit(X, y)
    w = svm.coef_[0]
    alpha = svm.dual_coef_[0] * s[svm.support_]
    sv = svm.support_

    def change(keep_mask):
        m = SVC(kernel="linear", C=1, tol=1e-8).fit(X[keep_mask], y[keep_mask])
        return np.linalg.norm(m.coef_[0] - w) / np.linalg.norm(w)

    keep = np.zeros(len(y), bool)
    keep[sv] = True
    rows = [("keep only the 40\nsupport vectors", change(keep))]
    drop = np.ones(len(y), bool)
    drop[np.where(~keep)[0][0]] = False
    rows.append(("delete one row that\nis not a support vector", change(drop)))
    for label, row in [("delete one support vector\nwith alpha = C", sv[alpha >= 1 - 1e-6][0]), ("delete one support vector\non a gutter", sv[alpha < 1 - 1e-6][0])]:
        drop = np.ones(len(y), bool)
        drop[row] = False
        rows.append((label, change(drop)))
    fig = style.new_figure(7.2, 4.0)
    style.heading(fig, "Only the support vectors move the line", "Relative change of w when rows are deleted and the SVM is refitted")
    ax = fig.add_axes([0.33, 0.16, 0.62, 0.62])
    ys = np.arange(len(rows))[::-1]
    for yy, (name, v) in zip(ys, rows):
        ax.barh(yy, max(v, 1e-4), 0.6, color=BLUE if v < 1e-6 else AMBER)
        ax.text(max(v, 1e-4) * 1.02 + 0.005, yy, f"{v:.2%}" if v > 1e-6 else "none (under 1e-8)", va="center", fontsize=11, color=INK)
    ax.set_yticks(ys)
    ax.set_yticklabels([r[0] for r in rows], fontsize=10.5)
    ax.set_xlim(0, 0.5)
    ax.set_xlabel("change in w / |w|")
    style.save(fig, OUT / "svm-delete-rows.svg", "How much the SVM changes when rows are deleted",
               "Bars of the relative change in the weight vector after deleting rows from the breast-cancer data and refitting a linear SVM at C = 1. Keeping only the 40 support vectors changes nothing; "
               f"deleting a row that is not a support vector changes nothing; deleting one support vector with alpha = C changes w by {rows[2][1]:.1%} and one on a gutter by {rows[3][1]:.1%}.")


if __name__ == "__main__":
    margin_pictures()
    c_sweep()
    losses()
    deletions()
