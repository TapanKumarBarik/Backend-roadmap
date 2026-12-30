"""Figures of content/ml/03-linear-models-and-svm/06-k-nearest-neighbours-for-classification-and-regression.

Needs numpy, matplotlib and scikit-learn. The eight customers are the constructed table of the lesson; the accuracies come from the lesson's own settings
(wine, breast cancer and digits from scikit-learn's bundled data, 5-fold cross-validation repeated 10 times for the scaling and k figures, 5 times for the noise
figure; random noise columns and random points use a fixed seed), so the numbers on the pictures are the lesson's numbers.

    python scripts/figures/ml/m03_06_knn.py
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import style
from sklearn.datasets import load_breast_cancer, load_digits, load_wine
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import RepeatedStratifiedKFold, cross_val_score, cross_validate
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from style import AMBER, AMBER_TEXT, INK, MUTED, PAPER, SUBTLE

OUT = style.ROOT / "content/ml/03-linear-models-and-svm/06-k-nearest-neighbours-for-classification-and-regression/images"
style.setup()
BLUE = "#2b5f8a"

CUSTOMERS = [(21, 230, 0), (47, 240, 1), (51, 340, 1), (31, 470, 0), (40, 570, 1), (50, 710, 1), (23, 320, 0), (24, 630, 0)]
QUERY = (40, 500)


def by_hand():
    data = np.array([(a, s) for a, s, _ in CUSTOMERS], dtype=float)
    label = np.array([c for _, _, c in CUSTOMERS])
    q = np.array(QUERY, dtype=float)
    mean, sd = data.mean(axis=0), data.std(axis=0)
    fig = style.new_figure(7, 4.3)
    style.heading(fig, "The same eight customers, two sets of distances", "The three nearest to the new customer, before and after scaling")
    for k, (name, pts, qq, units) in enumerate((("raw units", data, q, "the left axes are not to scale: a year counts as much as a dollar"),
                                                ("scaled (z-scores)", (data - mean) / sd, (q - mean) / sd, None))):
        ax = fig.add_axes([0.085 + k * 0.48, 0.27, 0.4, 0.5])
        d = np.sqrt(((pts - qq) ** 2).sum(axis=1))
        order = np.argsort(d)[:3]
        for j in order:
            ax.plot([qq[0], pts[j, 0]], [qq[1], pts[j, 1]], color=AMBER_TEXT, lw=1.8, zorder=1)
        for yes, marker, colour in ((0, "s", INK), (1, "o", BLUE)):
            m = label == yes
            ax.scatter(pts[m, 0], pts[m, 1], s=62, marker=marker, color=colour, edgecolor=PAPER, linewidth=1.2, zorder=3)
        ax.scatter([qq[0]], [qq[1]], s=190, marker="*", color=AMBER, edgecolor=INK, linewidth=1.2, zorder=4)
        for rank, j in enumerate(order):
            ax.annotate(f"{d[j]:.1f}" if k == 0 else f"{d[j]:.2f}", (pts[j, 0], pts[j, 1]), textcoords="offset points",
                        xytext=({0: (-10, -20), 1: (9, 6)}.get(rank, (7, -3)) if k == 0 else (7, 5)), fontsize=11, color=AMBER_TEXT, fontweight="bold")
        ax.set_title(name, fontsize=12, loc="left", color=INK, fontweight="bold")
        ax.set_xlabel("age (years)" if k == 0 else "age (z-score)")
        ax.set_ylabel("monthly spend" if k == 0 else "spend (z-score)", labelpad=2)
        ax.grid(True)
        ax.set_axisbelow(True)
        if k == 0:
            ax.set_xlim(15, 62)
            ax.set_ylim(180, 760)
        else:
            ax.set_xlim(-1.6, 2.2)
            ax.set_ylim(-1.5, 1.8)
    fig.text(0.085, 0.085, "squares: did not buy   circles: bought   star: new customer   labels: distance", fontsize=11, color=INK, ha="left")
    fig.text(0.085, 0.035, "left panel not to scale: raw distance is almost all spend", fontsize=11, color=MUTED, ha="left")
    style.save(fig, OUT / "by-hand-neighbours.svg", "Eight customers and the three nearest to a new one",
               "Two scatter plots of the same eight customers by age and monthly spend. Lines join the new customer, a star at age 40 and spend 500, to its three nearest "
               "neighbours. In raw units the nearest are at distances 31.3, 70.0 and 131.0 and two of the three did not buy. In scaled units the nearest are at 0.41, 0.78 "
               "and 1.32 and two of the three bought. Scaling changes which customers are nearest and so changes the prediction from no to yes.")


def scaling():
    cv = RepeatedStratifiedKFold(n_splits=5, n_repeats=10, random_state=0)
    rows = []
    for name, data in (("wine\n13 columns", load_wine()), ("breast cancer\n30 columns", load_breast_cancer()), ("digits\n64 pixel columns", load_digits())):
        X, y = data.data, data.target
        raw = cross_val_score(KNeighborsClassifier(5), X, y, cv=cv).mean()
        scaled = cross_val_score(make_pipeline(StandardScaler(), KNeighborsClassifier(5)), X, y, cv=cv).mean()
        rows.append((name, raw, scaled))
    fig = style.new_figure(7, 4.2)
    style.heading(fig, "Scaling helps a lot, a little, or not at all", "Cross-validated accuracy of 5-nearest neighbours, raw against standardised")
    ax = fig.add_axes([0.1, 0.22, 0.87, 0.56])
    x = np.arange(len(rows))
    w = 0.36
    raw = [r[1] for r in rows]
    sc = [r[2] for r in rows]
    ax.bar(x - w / 2, raw, w, color=SUBTLE, edgecolor=INK, linewidth=1.2, label="raw columns")
    ax.bar(x + w / 2, sc, w, color=AMBER, edgecolor=INK, linewidth=1.2, label="standardised")
    for i, (r, s) in enumerate(zip(raw, sc)):
        ax.text(i - w / 2, r + 0.012, f"{r:.3f}", ha="center", fontsize=12, color=INK)
        ax.text(i + w / 2, s + 0.012, f"{s:.3f}", ha="center", fontsize=12, color=INK, fontweight="bold")
    ax.set_xticks(x)
    ax.set_xticklabels([r[0] for r in rows])
    ax.set_ylim(0.5, 1.13)
    ax.set_ylabel("accuracy")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", ncol=2, frameon=False, fontsize=12, bbox_to_anchor=(0.5, 1.02))
    fig.text(0.1, 0.06, "digits: all columns are pixels on one scale already; scaling costs 0.010", fontsize=11, color=MUTED, ha="left")
    style.save(fig, OUT / "scaling-accuracy.svg", "Accuracy of 5-nearest neighbours on raw and standardised columns",
               "Grouped bars of cross-validated accuracy for three data sets. Wine rises from 0.706 on raw columns to 0.962 when standardised. Breast cancer rises from 0.931 to "
               "0.967. Digits falls slightly from 0.986 to 0.976, because all its columns are pixels on the same scale already.")


def choose_k():
    X, y = load_breast_cancer(return_X_y=True)
    cv = RepeatedStratifiedKFold(n_splits=5, n_repeats=10, random_state=0)
    ks = list(range(1, 52, 2))
    tr, te = [], []
    for k in ks:
        r = cross_validate(make_pipeline(StandardScaler(), KNeighborsClassifier(k)), X, y, cv=cv, return_train_score=True)
        tr.append(r["train_score"].mean())
        te.append(r["test_score"].mean())
    best = int(np.argmax(te))
    fig = style.new_figure(7, 4.3)
    style.heading(fig, "Training accuracy says k = 1; cross-validation says otherwise", "Breast cancer data, standardised columns, 5-fold x 10 repeats")
    ax = fig.add_axes([0.1, 0.19, 0.86, 0.6])
    ax.plot(ks, tr, color=SUBTLE, lw=2.6, marker="o", markersize=4.5, label="training accuracy")
    ax.plot(ks, te, color=BLUE, lw=2.8, marker="o", markersize=4.5, label="cross-validated accuracy")
    ax.scatter([ks[best]], [te[best]], s=160, color=AMBER, edgecolor=INK, linewidth=1.4, zorder=5)
    ax.annotate(f"best: k = {ks[best]}, {te[best]:.3f}", (ks[best], te[best]), xytext=(8, 0.989), textcoords="data", fontsize=12, color=AMBER_TEXT, fontweight="bold",
                arrowprops=dict(arrowstyle="-", color=AMBER_TEXT, lw=1.4))
    ax.text(2, 0.936, f"k = 1: training {tr[0]:.3f}, cross-validated {te[0]:.3f}", fontsize=12, color=INK)
    ax.set_xlabel("k (number of neighbours)")
    ax.set_ylabel("accuracy")
    ax.set_ylim(0.93, 1.005)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="center right", frameon=False, fontsize=12)
    style.save(fig, OUT / "choose-k.svg", "Training and cross-validated accuracy against k",
               f"Two curves against k from 1 to 51 for 5-nearest-neighbour style models on the breast cancer data. Training accuracy is {tr[0]:.3f} at k = 1, because each point is its own "
               f"nearest neighbour, and falls as k grows. Cross-validated accuracy is {te[0]:.3f} at k = 1, peaks at {te[best]:.3f} for k = {ks[best]} and drifts down to about 0.95 at k = 51.")
    return ks[best]


def curse():
    rng = np.random.default_rng(0)
    ds, share = (1, 2, 5, 10, 50, 100, 1000), []
    for d in ds:
        n_, m_ = [], []
        for _ in range(200):
            pts = rng.random((1000, d))
            q = rng.random(d)
            dist = np.sqrt(((pts - q) ** 2).sum(axis=1))
            n_.append(dist.min())
            m_.append(dist.mean())
        share.append(np.mean(n_) / np.mean(m_))
    X, y = load_breast_cancer(return_X_y=True)
    rng = np.random.default_rng(0)
    cv = RepeatedStratifiedKFold(n_splits=5, n_repeats=5, random_state=0)
    extras = (0, 10, 30, 100, 300, 1000)
    knn, logit = [], []
    for extra in extras:
        Xn = np.hstack([X, rng.standard_normal((len(y), extra))]) if extra else X
        row = []
        for model in (KNeighborsClassifier(5), KNeighborsClassifier(25), LogisticRegression(max_iter=2000)):
            row.append(cross_val_score(make_pipeline(StandardScaler(), model), Xn, y, cv=cv).mean())
        knn.append(row[0])
        logit.append(row[2])
    fig = style.new_figure(7, 4.2)
    style.heading(fig, "More dimensions, less meaning in 'nearest'", "Left: random points. Right: breast cancer plus columns of pure noise")
    ax = fig.add_axes([0.1, 0.26, 0.38, 0.48])
    ax.plot(range(len(ds)), share, color=AMBER_TEXT, lw=2.8, marker="o", markersize=6)
    ax.set_xticks(range(len(ds)))
    ax.set_xticklabels([str(d) for d in ds], fontsize=11)
    ax.set_xlabel("dimensions d")
    ax.set_ylabel("nearest / average distance", labelpad=2)
    ax.set_ylim(-0.03, 1.03)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.set_title("1,000 random points", fontsize=12, loc="left", color=INK, fontweight="bold")
    ax.text(0.04, 0.95, "near 1 means the nearest\npoint is as far as the rest", transform=ax.transAxes, fontsize=11, color=MUTED, va="top")
    ax2 = fig.add_axes([0.6, 0.26, 0.37, 0.48])
    ax2.plot(range(len(extras)), knn, color=BLUE, lw=2.8, marker="o", markersize=6, label="5-nearest neighbours")
    ax2.plot(range(len(extras)), logit, color=INK, lw=2.8, marker="s", markersize=6, label="logistic regression")
    ax2.set_xticks(range(len(extras)))
    ax2.set_xticklabels([str(e) for e in extras], fontsize=11)
    ax2.set_xlabel("noise columns added")
    ax2.set_ylabel("accuracy", labelpad=2)
    ax2.set_ylim(0.8, 1.0)
    ax2.grid(True, axis="y")
    ax2.set_axisbelow(True)
    ax2.set_title("30 real columns plus noise", fontsize=12, loc="left", color=INK, fontweight="bold")
    ax2.legend(loc="lower left", frameon=False, fontsize=11)
    fig.text(0.1, 0.085, "left: nearest distance as a share of the mean distance (200 repeats)", fontsize=11, color=MUTED, ha="left")
    fig.text(0.1, 0.035, "right: standardised columns, 5-fold cross-validation repeated 5 times", fontsize=11, color=MUTED, ha="left")
    style.save(fig, OUT / "curse-of-dimensionality.svg", "Distance concentration and noise columns",
               f"Left: for 1,000 random points, the nearest point is at {share[0]:.2f} of the average distance in 1 dimension and {share[-1]:.2f} of it in 1,000 dimensions, so nearest and typical points "
               f"become equally far. Right: adding noise columns to the breast cancer data lowers 5-nearest-neighbour accuracy from {knn[0]:.3f} to {knn[-1]:.3f} with 1,000 noise columns, while logistic regression "
               f"goes from {logit[0]:.3f} to {logit[-1]:.3f}.")


if __name__ == "__main__":
    by_hand()
    scaling()
    print("best k", choose_k())
    curse()
