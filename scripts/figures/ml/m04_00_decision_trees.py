"""Figures of content/ml/04-decision-trees-and-gradient-boosting/00-decision-trees-gini-entropy-and-information-gain.

Needs numpy, matplotlib and scikit-learn. Nothing here is random except through fixed seeds, so a figure drawn twice is the same file.
The depth chart repeats the lesson's own experiment (30 stratified splits of the breast-cancer data, seeds 0 to 29) and prints the numbers it plots,
so they can be compared with the lesson's "Observed output".
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import style
from matplotlib.colors import ListedColormap
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, SUBTLE, TINT

MODULE = style.ROOT / "content/ml/04-decision-trees-and-gradient-boosting/00-decision-trees-gini-entropy-and-information-gain"
OUT = MODULE / "images"
style.setup()

# The ten constructed customers of the lesson: (days since last login, cancelled?).
CUSTOMERS = [(1, 0), (2, 0), (3, 1), (5, 0), (6, 0), (9, 1), (12, 0), (14, 1), (20, 1), (25, 1)]


def gini(labels):
    n = len(labels)
    if n == 0:
        return 0.0
    p = sum(labels) / n
    return 1 - p * p - (1 - p) ** 2


def weighted_gini(cut):
    left = [y for d, y in CUSTOMERS if d <= cut]
    right = [y for d, y in CUSTOMERS if d > cut]
    return (len(left) * gini(left) + len(right) * gini(right)) / len(CUSTOMERS)


def customers_and_rules():
    fig = style.new_figure(7, 4.3)
    style.heading(fig, "Ten customers and two rules", "Both rules make 2 mistakes; the weighted Gini tells them apart")
    ax = fig.add_axes([0.06, 0.2, 0.9, 0.5])
    ax.set_xlim(-0.5, 27)
    ax.set_ylim(-0.5, 1.9)
    ax.spines[["left", "top", "right"]].set_visible(False)
    ax.set_yticks([])
    ax.set_xticks([0, 5, 10, 15, 20, 25])
    ax.set_xlabel("days since last login")
    for cut, color, name, score, y_text, align in ((7.5, MUTED, "rule A: cut at 7.5", weighted_gini(7.5), 1.62, "right"),
                                                  (13.0, AMBER_TEXT, "rule B: cut at 13", weighted_gini(13.0), 1.62, "left")):
        ax.axvline(cut, ymin=0.0, ymax=0.80, color=color, lw=2.6, ls=(0, (6, 3)))
        x_text = cut - 0.4 if align == "right" else cut + 0.4
        ax.text(x_text, y_text, f"{name}\nweighted Gini {score:.4f}", ha=align, va="center", fontsize=12, color=color, fontweight="bold")
    stayed = [d for d, y in CUSTOMERS if y == 0]
    gone = [d for d, y in CUSTOMERS if y == 1]
    ax.scatter(stayed, [0] * len(stayed), s=210, color=INK, edgecolor=PAPER, linewidth=1.6, zorder=3, marker="o")
    ax.scatter(gone, [0] * len(gone), s=210, color=AMBER, edgecolor=INK, linewidth=1.6, zorder=3, marker="s")
    ax.annotate("stayed at\n12 days", xy=(12, 0.13), xytext=(10.25, 0.72), fontsize=12, color=INK, ha="center", va="center",
                arrowprops={"arrowstyle": "-|>", "color": MUTED, "lw": 1.2, "shrinkA": 2, "shrinkB": 6})
    ax.annotate("cancelled\nat 3 days", xy=(3, 0.13), xytext=(3.0, 0.72), fontsize=12, color=INK, ha="center", va="center",
                arrowprops={"arrowstyle": "-|>", "color": MUTED, "lw": 1.2, "shrinkA": 2, "shrinkB": 6})
    fig.text(0.06, 0.07, "●  stayed", fontsize=12, color=INK, ha="left", va="center")
    fig.text(0.2, 0.07, "■  cancelled", fontsize=12, color=AMBER_TEXT, ha="left", va="center")
    style.save(fig, OUT / "customers-and-rules.svg", "Ten customers and two candidate rules",
               "Ten customers placed on a line by days since last login. Stayed customers are dark circles, cancelled customers are amber squares. "
               "Rule A cuts at 7.5 days and rule B at 13 days; both misclassify two customers, but rule B has the lower weighted Gini, 0.2857 against 0.3200, "
               "because everyone to its right cancelled.")


def weighted_by_cut():
    days = [d for d, _ in CUSTOMERS]
    cuts = [(a + b) / 2 for a, b in zip(days, days[1:])]
    scores = [weighted_gini(c) for c in cuts]
    fig = style.new_figure(7, 4.5)
    style.heading(fig, "Weighted Gini at every possible cut", "Lower is better; the starting point (no cut) is 0.5")
    ax = fig.add_axes([0.1, 0.15, 0.86, 0.68])
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.axhline(0.5, color=SUBTLE, lw=1.2, ls=(0, (5, 4)))
    ax.text(25.6, 0.505, "no cut: 0.5", ha="right", va="bottom", fontsize=12, color=MUTED)
    ax.plot(cuts, scores, color=MUTED, lw=2, zorder=2)
    ax.scatter(cuts, scores, s=70, color=INK, zorder=3)
    best = int(np.argmin(scores))
    ax.scatter([cuts[best]], [scores[best]], s=190, color=AMBER, edgecolor=INK, linewidth=1.8, zorder=4)
    ax.annotate(f"best: cut at {cuts[best]:g}\n{scores[best]:.4f}", xy=(cuts[best], scores[best]), xytext=(17.5, 0.2), fontsize=12, color=AMBER_TEXT, fontweight="bold",
                ha="center", va="center", arrowprops={"arrowstyle": "-|>", "color": AMBER_TEXT, "lw": 1.3, "shrinkB": 8})
    a = cuts.index(7.5)
    ax.annotate(f"cut at 7.5\n{scores[a]:.4f}", xy=(7.5, scores[a]), xytext=(5.6, 0.17), fontsize=12, color=MUTED, ha="center", va="center",
                arrowprops={"arrowstyle": "-|>", "color": MUTED, "lw": 1.2, "shrinkB": 6})
    ax.set_xlabel("where the cut is (days since last login)")
    ax.set_ylabel("weighted Gini of the two groups")
    ax.set_xlim(0, 26)
    ax.set_ylim(0.1, 0.56)
    style.save(fig, OUT / "weighted-gini-by-cut.svg", "Weighted Gini at each of the nine cuts",
               "A line chart of the weighted Gini impurity of the ten customers for each of the nine possible cuts on days since last login. "
               "The score goes down and up along the cuts, with two low points: 0.3200 at 7.5 days and the lowest, 0.2857, at 13 days. No cut reaches 0.")


def impurity_curves():
    p = np.linspace(0.0005, 0.9995, 400)
    gini_curve = 1 - p ** 2 - (1 - p) ** 2
    entropy_curve = -(p * np.log2(p) + (1 - p) * np.log2(1 - p))
    error_curve = np.minimum(p, 1 - p)
    fig = style.new_figure(7, 4.6)
    style.heading(fig, "Three ways to score how mixed a group is", "Two classes; p is the share of one of them")
    ax = fig.add_axes([0.1, 0.15, 0.86, 0.68])
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.plot(p, entropy_curve, color=INK, lw=3, zorder=3)
    ax.plot(p, gini_curve, color=AMBER_TEXT, lw=3, zorder=3)
    ax.plot(p, error_curve, color=MUTED, lw=2.4, ls=(0, (6, 3)), zorder=3)
    ax.text(0.5, 1.035, "entropy, in bits", color=INK, fontsize=13, fontweight="bold", ha="center", va="bottom")
    ax.text(0.5, 0.515, "Gini", color=AMBER_TEXT, fontsize=13, fontweight="bold", ha="center", va="bottom")
    ax.text(0.5, 0.16, "dashed: mistakes,\na straight-sided tent", color=MUTED, fontsize=12, ha="center", va="center")
    ax.set_xlabel("p, the share of one class in the group")
    ax.set_ylabel("score")
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1.18)
    ax.set_xticks([0, 0.25, 0.5, 0.75, 1])
    ax.set_yticks([0, 0.25, 0.5, 0.75, 1])
    style.save(fig, OUT / "impurity-curves.svg", "Gini, entropy and mistakes against the class share",
               "Three curves of impurity for a two-class group against p, the share of one class. Entropy in bits rises to 1 at p = 0.5, Gini rises to 0.5, "
               "and the misclassification score is a straight-sided tent that also peaks at 0.5. Entropy and Gini are smooth curves that bend away from "
               "the straight line, which is why they reward a split that makes a pure group; the tent does not.")


def depth_chart():
    from sklearn.datasets import load_breast_cancer
    from sklearn.model_selection import train_test_split
    from sklearn.tree import DecisionTreeClassifier

    X, y = load_breast_cancer(return_X_y=True)
    depths = [1, 2, 3, 4, 5, 6, 8, 10, 12, None]
    rows = []
    for depth in depths:
        train_scores, test_scores = [], []
        for seed in range(30):
            Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, stratify=y, random_state=seed)
            model = DecisionTreeClassifier(max_depth=depth, random_state=0).fit(Xa, ya)
            train_scores.append(model.score(Xa, ya))
            test_scores.append(model.score(Xb, yb))
        rows.append((np.mean(train_scores), np.mean(test_scores), np.std(test_scores)))
        print(f"depth {depth}: train {rows[-1][0]:.3f} test {rows[-1][1]:.3f} +/- {rows[-1][2]:.3f}")
    x = list(range(len(depths)))
    train, test, spread = (np.array(c) for c in zip(*rows))
    fig = style.new_figure(7, 4.7)
    style.heading(fig, "Deeper trees fit the training rows better, not new rows", "Breast-cancer data, 30 random splits (569 patients)")
    ax = fig.add_axes([0.1, 0.17, 0.86, 0.65])
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.axhline(0.629, color=SUBTLE, lw=1.2, ls=(0, (5, 4)))
    ax.text(len(depths) - 1.1, 0.64, "always answer 'benign': 0.629", ha="right", va="bottom", fontsize=12, color=MUTED)
    ax.fill_between(x, test - spread, test + spread, color=TINT, alpha=0.9, zorder=1)
    ax.plot(x, train, color=INK, lw=3, marker="o", markersize=8, zorder=4)
    ax.plot(x, test, color=AMBER_TEXT, lw=3, marker="s", markersize=8, zorder=4)
    ax.text(0.6, 1.045, "training rows", color=INK, fontsize=13, fontweight="bold", ha="left", va="bottom")
    ax.text(4.5, 0.855, "new rows (band: ±1 standard deviation)", color=AMBER_TEXT, fontsize=12, fontweight="bold", ha="center", va="top")
    ax.set_xticks(x)
    ax.set_xticklabels([str(d) if d else "none" for d in depths])
    ax.set_xlabel("max_depth")
    ax.set_ylabel("accuracy")
    ax.set_ylim(0.6, 1.1)
    ax.set_yticks([0.6, 0.7, 0.8, 0.9, 1.0])
    style.save(fig, OUT / "depth-train-test.svg", "Training and test accuracy against tree depth",
               "Mean accuracy over 30 random splits of the breast-cancer data for decision trees of increasing maximum depth. Training accuracy climbs from 0.93 "
               "at depth 1 to 1.00 once the tree is deep enough to give every row its own leaf; accuracy on new rows rises to about 0.93 at depth 3 and does "
               "not improve after that. A model that always answers 'benign' scores 0.629.")


def iris_partition():
    from matplotlib.patches import Rectangle
    from sklearn.datasets import load_iris
    from sklearn.tree import DecisionTreeClassifier

    iris = load_iris()
    X = iris.data[:, 2:4]                     # petal length, petal width
    y = iris.target
    # Two root cuts tie exactly (petal length 2.45 and petal width 0.8 both isolate the 50 setosa flowers); scikit-learn breaks the tie with its random
    # feature order, and seed 2 happens to choose the petal length, which gives the more instructive picture.
    tree = DecisionTreeClassifier(max_depth=2, random_state=2).fit(X, y)
    t = tree.tree_
    names = ["petal length", "petal width"]
    xlim, ylim = (0.8, 7.2), (-0.05, 2.7)
    shade = ["#f3ece1", "#e4e4de", "#f6d9ad"]
    fig = style.new_figure(7, 5.0)
    style.heading(fig, "A tree cuts the page into rectangles", "Iris flowers, petal length against petal width, a tree of depth 2")
    ax = fig.add_axes([0.1, 0.14, 0.86, 0.7])
    cuts = []

    def walk(node, box):
        """Draw one rectangle per leaf and remember each cut with the box it lies in."""
        (x0, x1), (y0, y1) = box
        if t.children_left[node] == -1:
            ax.add_patch(Rectangle((x0, y0), x1 - x0, y1 - y0, facecolor=shade[int(np.argmax(t.value[node]))], edgecolor="none", zorder=1))
            return
        f, c = int(t.feature[node]), float(t.threshold[node])
        if f == 0:
            cuts.append((f, c, (y0, y1), (x0, x1)))
            walk(t.children_left[node], ((x0, c), (y0, y1)))
            walk(t.children_right[node], ((c, x1), (y0, y1)))
        else:
            cuts.append((f, c, (x0, x1), (y0, y1)))
            walk(t.children_left[node], ((x0, x1), (y0, c)))
            walk(t.children_right[node], ((x0, x1), (c, y1)))

    walk(0, (xlim, ylim))
    for feature, value, (lo, hi), _ in cuts:
        if feature == 0:
            ax.plot([value, value], [lo, hi], color=INK, lw=2.2, zorder=2)
            ax.text(value + 0.07, hi - 0.06, f"{names[0]} {value:.2f}", fontsize=12, color=INK, va="top", ha="left", zorder=4)
        else:
            ax.plot([lo, hi], [value, value], color=INK, lw=2.2, zorder=2)
            ax.text(lo + 0.07, value + 0.06, f"{names[1]} {value:.2f}", fontsize=12, color=INK, va="bottom", ha="left", zorder=4)
    for label, marker, color, name in ((0, "o", INK, "setosa"), (1, "^", MUTED, "versicolor"), (2, "s", AMBER_TEXT, "virginica")):
        ax.scatter(X[y == label, 0], X[y == label, 1], s=44, marker=marker, color=color, edgecolor=PAPER, linewidth=0.8, label=name, zorder=3)
    ax.legend(loc="lower right", fontsize=12, frameon=True, facecolor=PAPER, edgecolor=CARD_EDGE).set_zorder(5)
    ax.set_xlabel("petal length (cm)")
    ax.set_ylabel("petal width (cm)")
    ax.set_xlim(*xlim)
    ax.set_ylim(*ylim)
    print("iris depth-2 tree cuts:", [(names[f], round(v, 2)) for f, v, _, _ in cuts], " training accuracy", tree.score(X, y))
    style.save(fig, OUT / "iris-partition.svg", "Decision regions of a depth-2 tree on the iris data",
               "A scatter plot of 150 iris flowers by petal length and petal width, divided into three rectangular regions by a decision tree of depth 2. "
               "The first cut, at petal length 2.45 cm, separates all of the setosa flowers from the rest; the second cut, at petal width 1.75 cm on the right-hand side only, separates most versicolor from virginica.")


if __name__ == "__main__":
    customers_and_rules()
    weighted_by_cut()
    impurity_curves()
    depth_chart()
    iris_partition()
