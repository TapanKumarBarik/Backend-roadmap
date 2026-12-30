"""Figures of content/ml/03-linear-models-and-svm/05-naive-bayes-gaussian-and-multinomial.

Needs numpy, matplotlib and scikit-learn. Every number a figure plots is recomputed here with the lesson's own seeds and printed, so it can be compared with the
lesson's "Observed output": the constructed messages and exclamation marks of sections 1 to 5, the breast-cancer cross-validated probabilities of section 7
and the simulated corpus of section 8.
"""
import sys
from math import exp, pi, sqrt
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import style
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, SUBTLE, TINT

MODULE = style.ROOT / "content/ml/03-linear-models-and-svm/05-naive-bayes-gaussian-and-multinomial"
OUT = MODULE / "images"
style.setup()

MESSAGES = [("free win now", "spam"), ("win free free", "spam"), ("free now", "spam"), ("meeting report", "ham"), ("lunch meeting", "ham"),
            ("report now lunch", "ham"), ("free lunch meeting", "ham"), ("meeting report lunch", "ham")]
VOCABULARY = ["free", "win", "now", "meeting", "report", "lunch"]


def smoothing_bars():
    counts = {w: 0 for w in VOCABULARY}
    for text, label in MESSAGES:
        if label == "spam":
            for w in text.split():
                counts[w] += 1
    total = sum(counts.values())
    raw = [counts[w] / total for w in VOCABULARY]
    smooth = [(counts[w] + 1) / (total + len(VOCABULARY)) for w in VOCABULARY]
    print("smoothing bars: raw", [round(v, 4) for v in raw], "smoothed", [round(v, 4) for v in smooth])
    fig = style.new_figure(7, 4.4)
    style.heading(fig, "What one added count does to P(word | spam)", "The 8 words of the 3 spam messages, 6 words in the vocabulary")
    ax = fig.add_axes([0.1, 0.16, 0.86, 0.64])
    x = np.arange(len(VOCABULARY))
    w = 0.38
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.bar(x - w / 2, raw, w, color=INK, zorder=3)
    ax.bar(x + w / 2, smooth, w, color=AMBER, edgecolor=INK, linewidth=1.2, zorder=3)
    for i, v in enumerate(raw):
        if v == 0:
            ax.text(i - w / 2, 0.012, "0", ha="center", va="bottom", fontsize=12, color=INK, fontweight="bold")
    ax.text(0.5, 0.505, "alpha = 0: three words get probability 0", ha="center", va="center", fontsize=12, color=INK, fontweight="bold", transform=ax.transAxes)
    ax.text(0.5, 0.435, "alpha = 1: every word keeps a little", ha="center", va="center", fontsize=12, color=AMBER_TEXT, fontweight="bold", transform=ax.transAxes)
    ax.set_xticks(x)
    ax.set_xticklabels(VOCABULARY)
    ax.set_ylabel("P(word | spam)")
    ax.set_ylim(0, 0.62)
    style.save(fig, OUT / "smoothing-zero-counts.svg", "Word probabilities in the spam class, without and with smoothing",
               "Grouped bars for the six words of the vocabulary: the share of the spam class's eight words that each word makes up, with no smoothing (dark) and with one added count "
               "(amber). Meeting, report and lunch never occur in spam, so without smoothing their probability is exactly 0; with alpha 1 each gets 0.0714 and the others shrink a little.")


def gaussian_bells():
    marks = {"spam": [2, 3, 4], "ham": [0, 0, 1, 0, 1]}
    n = 8

    def stats(v):
        m = sum(v) / len(v)
        return m, sum((x - m) ** 2 for x in v) / len(v)

    def density(x, m, v):
        return exp(-((x - m) ** 2) / (2 * v)) / sqrt(2 * pi * v)

    xs = np.linspace(-1.5, 6, 400)
    fig = style.new_figure(7, 5.6)
    style.heading(fig, "Gaussian naive Bayes with one column", "Exclamation marks per message: 3 spam, 5 ham (constructed)")
    top = fig.add_axes([0.1, 0.5, 0.86, 0.33])
    bottom = fig.add_axes([0.1, 0.11, 0.86, 0.28], sharex=top)
    colours = {"spam": AMBER_TEXT, "ham": INK}
    for label, v in marks.items():
        m, var = stats(v)
        top.plot(xs, [len(v) / n * density(x, m, var) for x in xs], color=colours[label], lw=3)
        top.scatter(v, [0.0] * len(v), s=90, color=AMBER if label == "spam" else INK, edgecolor=INK, linewidth=1.2, zorder=5, clip_on=False,
                    marker="s" if label == "spam" else "o")
    top.text(4.0, 0.3, "spam: prior 3/8\ntimes its bell", color=AMBER_TEXT, fontsize=12, fontweight="bold", ha="center", va="center")
    top.text(1.05, 0.42, "ham: prior 5/8\ntimes its bell", color=INK, fontsize=12, fontweight="bold", ha="left", va="center")
    top.set_ylabel("prior x density")
    top.set_ylim(0, 0.6)
    top.tick_params(labelbottom=False)
    top.set_yticks([0, 0.2, 0.4, 0.6])
    post = []
    for x in xs:
        s = {label: len(v) / n * density(x, *stats(v)) for label, v in marks.items()}
        post.append(s["spam"] / (s["spam"] + s["ham"]))
    bottom.grid(True, axis="y")
    bottom.set_axisbelow(True)
    bottom.plot(xs, post, color=INK, lw=3)
    bottom.scatter([2], [0.9724], s=150, color=AMBER, edgecolor=INK, linewidth=1.8, zorder=5)
    bottom.annotate("2 marks: 0.9724", xy=(2, 0.9724), xytext=(4.1, 0.55), fontsize=12, color=AMBER_TEXT, fontweight="bold", ha="center", va="center",
                    arrowprops={"arrowstyle": "-|>", "color": AMBER_TEXT, "lw": 1.3, "shrinkB": 8})
    bottom.set_ylabel("P(spam)")
    bottom.set_xlabel("exclamation marks in the message")
    bottom.set_ylim(-0.05, 1.08)
    bottom.set_xlim(-1.5, 6)
    print("gaussian: P(spam | 2 marks) =", round(post[int(np.argmin(np.abs(xs - 2)))], 4))
    style.save(fig, OUT / "gaussian-bells.svg", "Two bell curves and the posterior they give",
               "Top: for each class, its prior times a bell curve fitted to its exclamation-mark counts; the three spam messages (amber squares) have 2, 3 and 4 marks and the five ham messages "
               "(dark circles) have 0, 0, 1, 0 and 1. Bottom: the probability of spam, which rises from near 0 at 0 marks to 0.9724 at 2 marks and to 1 beyond 3.")


def reliability():
    from sklearn.datasets import load_breast_cancer
    from sklearn.linear_model import LogisticRegression
    from sklearn.model_selection import StratifiedKFold, cross_val_predict
    from sklearn.naive_bayes import GaussianNB
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler

    X, y = load_breast_cancer(return_X_y=True)
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=0)
    models = {"naive Bayes": (GaussianNB(), INK, "o"),
              "logistic regression": (make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)), AMBER_TEXT, "s")}
    edges = [0, 0.01, 0.1, 0.5, 0.9, 0.99, 1.0001]
    fig = style.new_figure(7, 5.2)
    style.heading(fig, "Do the probabilities mean what they say?", "Breast-cancer data, 5-fold cross-validated P(benign), six bins")
    ax = fig.add_axes([0.11, 0.15, 0.85, 0.68])
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.plot([0, 1], [0, 1], color=SUBTLE, lw=1.4, ls=(0, (5, 4)), zorder=1)
    ax.text(0.3, 0.37, "a perfect model", color=MUTED, fontsize=12, rotation=33, ha="center", va="bottom")
    for name, (model, colour, marker) in models.items():
        p = cross_val_predict(model, X, y, cv=cv, method="predict_proba")[:, 1]
        xs, ys, sizes = [], [], []
        for lo, hi in zip(edges, edges[1:]):
            inside = (p >= lo) & (p < hi)
            if inside.any():
                xs.append(p[inside].mean())
                ys.append(y[inside].mean())
                sizes.append(inside.sum())
        print(name, [(round(a, 3), round(b, 3), int(c)) for a, b, c in zip(xs, ys, sizes)])
        ax.plot(xs, ys, color=colour, lw=1.2, alpha=0.5, zorder=2)
        ax.scatter(xs, ys, s=[40 + 1.3 * s for s in sizes], color=colour if marker == "o" else AMBER, edgecolor=INK, linewidth=1.4, marker=marker, zorder=4)
    ax.text(0.03, 0.92, "naive Bayes (dark circles)", color=INK, fontsize=12, fontweight="bold", ha="left", va="center")
    ax.text(0.03, 0.85, "logistic regression (amber squares)", color=AMBER_TEXT, fontsize=12, fontweight="bold", ha="left", va="center")
    ax.text(0.97, 0.1, "marker size = rows in the bin.\nNaive Bayes: 355 rows said 'about 1.0',\nand 95.5% of them were benign.", color=INK, fontsize=12, ha="right", va="center")
    ax.set_xlabel("mean predicted P(benign) in the bin")
    ax.set_ylabel("share of the rows in the bin that are benign")
    ax.set_xlim(-0.03, 1.03)
    ax.set_ylim(-0.05, 1.05)
    style.save(fig, OUT / "reliability.svg", "Reliability of naive Bayes and logistic regression probabilities",
               "A reliability diagram on the breast-cancer data. Rows are put in six bins by predicted probability of benign, and each bin is plotted at its mean prediction against the share of its rows "
               "that are benign. Logistic regression stays close to the diagonal. Naive Bayes puts almost every row at the extremes: 355 rows near 1.0 of which 95.5% are benign, and 189 rows near 0 of which 3.7% are benign.")


def duplicates():
    from sklearn.datasets import load_breast_cancer
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import log_loss
    from sklearn.model_selection import StratifiedKFold, cross_val_predict
    from sklearn.naive_bayes import GaussianNB
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler

    X, y = load_breast_cancer(return_X_y=True)
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=0)
    ks = [1, 2, 4, 8, 16]
    nb_loss, lr_loss, conf = [], [], []
    for k in ks:
        Xk = np.tile(X, (1, k))
        nb = cross_val_predict(GaussianNB(), Xk, y, cv=cv, method="predict_proba")
        lr = cross_val_predict(make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)), Xk, y, cv=cv, method="predict_proba")
        nb_loss.append(log_loss(y, nb))
        lr_loss.append(log_loss(y, lr))
        conf.append(nb.max(1).mean())
    print("duplicates: NB log loss", [round(v, 3) for v in nb_loss], "LR", [round(v, 3) for v in lr_loss], "confidence", [round(v, 3) for v in conf])
    fig = style.new_figure(7, 4.6)
    style.heading(fig, "Copied columns make naive Bayes over-sure",
                  "Breast-cancer data, each of the 30 columns copied k times")
    ax = fig.add_axes([0.1, 0.16, 0.86, 0.62])
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    x = np.arange(len(ks))
    ax.plot(x, nb_loss, color=INK, lw=3, marker="o", markersize=9, zorder=3)
    ax.plot(x, lr_loss, color=AMBER_TEXT, lw=3, marker="s", markersize=9, zorder=3)
    ax.text(2.0, 1.62, "naive Bayes", color=INK, fontsize=13, fontweight="bold", ha="center")
    ax.text(2.0, 0.30, "logistic regression", color=AMBER_TEXT, fontsize=13, fontweight="bold", ha="center")
    ax.set_xticks(x)
    ax.set_xticklabels([f"{k}\n({30 * k})" for k in ks])
    ax.set_xlabel("copies of each column (columns in total)")
    ax.set_ylabel("log loss (lower is better)")
    ax.set_ylim(0, 2.3)
    style.save(fig, OUT / "duplicated-columns.svg", "Log loss against the number of copies of each column",
               "Log loss of cross-validated predictions on the breast-cancer data when every column is copied k times. Naive Bayes rises from 0.604 at k=1 to 2.023 at k=16 although its accuracy "
               "stays at 0.935 to 0.938; logistic regression stays between 0.074 and 0.118.")


def alpha_sweep():
    from sklearn.naive_bayes import MultinomialNB

    V = 40
    rng = np.random.default_rng(0)
    base = rng.dirichlet(np.ones(V) * 0.5)
    topic = np.stack([base.copy(), base.copy()])
    topic[0, :5] *= 6
    topic[1, 5:10] *= 6
    topic /= topic.sum(axis=1, keepdims=True)

    def corpus(n_per_class, length, seed):
        r = np.random.default_rng(seed)
        X = np.vstack([r.multinomial(length, topic[c], size=n_per_class) for c in (0, 1)])
        return X, np.repeat([0, 1], n_per_class)

    X_test, y_test = corpus(500, 20, seed=999)
    alphas = [1e-10, 1e-3, 0.1, 0.5, 1.0, 5.0, 20.0]
    results = {}
    for n in (3, 10, 50):
        row = []
        for alpha in alphas:
            accs = []
            for seed in range(20):
                X, y = corpus(n, 20, seed)
                with np.errstate(divide="ignore", invalid="ignore"):
                    accs.append(MultinomialNB(alpha=alpha).fit(X, y).score(X_test, y_test))
            row.append(np.mean(accs))
        results[n] = row
        print("alpha sweep", n, [round(v, 3) for v in row])
    fig = style.new_figure(7, 4.7)
    style.heading(fig, "Accuracy against the smoothing constant alpha", "Simulated corpus: 40 words, 20 words per document, 20 training sets per point")
    ax = fig.add_axes([0.1, 0.17, 0.86, 0.63])
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    styles = {3: (MUTED, "o", "3 documents per class"), 10: (INK, "s", "10 per class"), 50: (AMBER_TEXT, "D", "50 per class")}
    x = np.arange(len(alphas))
    for n, row in results.items():
        colour, marker, label = styles[n]
        ax.plot(x, row, color=colour, lw=2.8, marker=marker, markersize=8, zorder=3, label=label)
    leg = ax.legend(loc="lower right", frameon=False, fontsize=12)
    for text in leg.get_texts():
        text.set_color(INK)
    ax.set_xticks(x)
    ax.set_xticklabels(["1e-10", "0.001", "0.1", "0.5", "1", "5", "20"])
    ax.set_xlabel("alpha (added to every word count)")
    ax.set_ylabel("test accuracy")
    ax.set_ylim(0.74, 1.02)
    style.save(fig, OUT / "alpha-sweep.svg", "Test accuracy against alpha for three training-set sizes",
               "On a simulated two-topic corpus, test accuracy against the smoothing constant alpha for training sets of 3, 10 and 50 documents per class. With alpha near zero the accuracy is 0.762, 0.784 "
               "and 0.977; it is highest between about 0.5 and 5 (0.990 to 0.993 with 3 documents per class) and falls slightly for alpha 20.")


if __name__ == "__main__":
    smoothing_bars()
    gaussian_bells()
    reliability()
    duplicates()
    alpha_sweep()
