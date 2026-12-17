"""Figures of content/ml/03-linear-models-and-svm/06-handling-class-imbalance-weights-smote-thresholds.

Needs numpy, matplotlib, scikit-learn and imbalanced-learn, and the credit-card data of Dal Pozzolo et al. (ULB) from OpenML, downloaded by
fetch_openml(data_id=1597) into scikit-learn's data folder (about 150 MB). Splits and seeds are those of the lesson's workflows, so the pictures and the printed
outputs agree.
"""
import sys
import warnings
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from imblearn.over_sampling import SMOTE, RandomOverSampler
from imblearn.under_sampling import RandomUnderSampler
from sklearn.datasets import fetch_openml
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, precision_recall_curve
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, RED, SUBTLE

warnings.filterwarnings("ignore")
MODULE = style.ROOT / "content/ml/03-linear-models-and-svm/06-handling-class-imbalance-weights-smote-thresholds"
OUT = MODULE / "images"
style.setup()
BLUE, TEAL, GREY = "#2b5f8a", "#1d7f72", "#8a9099"
METHODS = ["plain", "class_weight balanced", "random undersampling", "random oversampling", "SMOTE"]
COLOURS = {"plain": INK, "class_weight balanced": BLUE, "random undersampling": RED, "random oversampling": TEAL, "SMOTE": AMBER}
SHORT = {"plain": "plain", "class_weight balanced": "class weights", "random undersampling": "undersampling", "random oversampling": "oversampling", "SMOTE": "SMOTE"}

frame = fetch_openml(data_id=1597, as_frame=True, parser="auto").frame
Y = frame["Class"].astype(int).to_numpy()
AMOUNT = frame["Amount"].astype(float).to_numpy()
X = frame.drop(columns=["Class"]).astype(float)
X["Amount"] = np.log1p(X["Amount"])
X = X.to_numpy()


def split(seed):
    tr, rest = train_test_split(np.arange(len(Y)), test_size=0.4, stratify=Y, random_state=seed)
    va, te = train_test_split(rest, test_size=0.5, stratify=Y[rest], random_state=seed)
    sc = StandardScaler().fit(X[tr])
    return tr, va, te, sc


def fit(method, Xtr, ytr, seed):
    model = LogisticRegression(max_iter=2000, class_weight="balanced" if method == "class_weight balanced" else None)
    if method == "random undersampling":
        Xtr, ytr = RandomUnderSampler(random_state=seed).fit_resample(Xtr, ytr)
    elif method == "random oversampling":
        Xtr, ytr = RandomOverSampler(random_state=seed).fit_resample(Xtr, ytr)
    elif method == "SMOTE":
        Xtr, ytr = SMOTE(random_state=seed).fit_resample(Xtr, ytr)
    return model.fit(Xtr, ytr)


def best_f1_threshold(score, y):
    p, r, t = precision_recall_curve(y, score)
    f1 = 2 * p[:-1] * r[:-1] / np.maximum(p[:-1] + r[:-1], 1e-12)
    return t[np.argmax(f1)]


def f1_at(y, pred):
    tp = ((pred == 1) & (y == 1)).sum()
    fp = ((pred == 1) & (y == 0)).sum()
    fn = ((pred == 0) & (y == 1)).sum()
    return 2 * tp / max(2 * tp + fp + fn, 1)


def run_all():
    """The five methods on five splits: average precision and the F1 at the threshold picked on the validation rows, plus seed 0 scores for the curves."""
    ap, f1 = {m: [] for m in METHODS}, {m: [] for m in METHODS}
    seed0 = {}
    for seed in range(5):
        tr, va, te, sc = split(seed)
        Xtr, Xva, Xte = sc.transform(X[tr]), sc.transform(X[va]), sc.transform(X[te])
        for m in METHODS:
            model = fit(m, Xtr, Y[tr], seed)
            pv, pt = model.predict_proba(Xva)[:, 1], model.predict_proba(Xte)[:, 1]
            ap[m].append(average_precision_score(Y[te], pt))
            f1[m].append(f1_at(Y[te], (pt >= best_f1_threshold(pv, Y[va])).astype(int)))
            if seed == 0:
                seed0[m] = pt
        if seed == 0:
            seed0["y"] = Y[te]
    return ap, f1, seed0


def pr_curves(seed0):
    y = seed0["y"]
    fig = style.new_figure(7.2, 5.0)
    style.heading(fig, "Same ranking quality, one clear loser", f"Precision-recall curves on {len(y):,} held-out transactions ({int(y.sum())} frauds)")
    ax = fig.add_axes([0.13, 0.14, 0.82, 0.68])
    for m in METHODS:
        p, r, _ = precision_recall_curve(y, seed0[m])
        ax.plot(r, p, color=COLOURS[m], linewidth=2.0, label=f"{SHORT[m]}  (AP {average_precision_score(y, seed0[m]):.3f})", zorder=3 if m == "plain" else 2)
    ax.axhline(y.mean(), color=SUBTLE, linewidth=1.2, linestyle="--")
    ax.text(0.42, y.mean() + 0.05, f"a model that guesses: precision {y.mean():.4f}", ha="left", fontsize=11, color=MUTED)
    ax.set_xlabel("recall")
    ax.set_ylabel("precision")
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1.02)
    ax.legend(loc="lower left", frameon=False, fontsize=11)
    style.save(fig, OUT / "imbalance-pr-curves.svg", "Precision-recall curves of five ways to treat a rare class",
               "Precision against recall for logistic regression on the credit-card fraud data, held-out split 0. Plain, class-weighted, oversampled and SMOTE models lie almost on top of each other "
               f"(average precision {average_precision_score(y, seed0['plain']):.3f}, {average_precision_score(y, seed0['class_weight balanced']):.3f}, {average_precision_score(y, seed0['random oversampling']):.3f}, "
               f"{average_precision_score(y, seed0['SMOTE']):.3f}); random undersampling is clearly lower ({average_precision_score(y, seed0['random undersampling']):.3f}). A dashed line marks the base rate of 0.17 percent.")


def probabilities(seed0):
    y = seed0["y"]
    tr, _, _, _ = split(0)
    n1, n0 = int(Y[tr].sum()), int((Y[tr] == 0).sum())
    w = n0 / n1
    rep = lambda p, beta: np.clip(beta * p / (beta * p - p + 1), 0, 1)
    rows = [("plain", seed0["plain"], 1.0), ("class weights", seed0["class_weight balanced"], 1 / w), ("undersampling", seed0["random undersampling"], n1 / n0)]
    fig = style.new_figure(7.2, 4.4)
    style.heading(fig, "Weights and resampling inflate the probabilities", "Mean predicted probability divided by the true fraud rate (1 = right)")
    ax = fig.add_axes([0.22, 0.17, 0.74, 0.62])
    ys = np.arange(len(rows))[::-1]
    for yy, (name, p, beta) in zip(ys, rows):
        raw = p.mean() / y.mean()
        ax.barh(yy + 0.17, raw, 0.3, color=AMBER, label="as trained" if yy == ys[0] else None)
        ax.text(raw * 1.1, yy + 0.17, f"{raw:.1f}", va="center", fontsize=11, color=INK)
        if name != "plain":
            fixed = rep(p, beta).mean() / y.mean()
            ax.barh(yy - 0.17, fixed, 0.3, color=BLUE, label="odds divided back" if yy == ys[1] else None)
            ax.text(fixed * 1.1, yy - 0.17, f"{fixed:.1f}", va="center", fontsize=11, color=INK)
    ax.axvline(1.0, color=INK, linewidth=1.2)
    ax.set_xscale("log")
    ax.set_xlim(0.5, 200)
    ax.set_yticks(ys)
    ax.set_yticklabels([r[0] for r in rows])
    ax.set_xlabel("mean predicted probability / true rate (log scale)")
    ax.legend(loc="upper right", frameon=False, fontsize=11)
    style.save(fig, OUT / "imbalance-probabilities.svg", "How far each method moves the predicted probabilities",
               "Bars of the mean predicted fraud probability divided by the true fraud rate on log axes. Plain logistic regression is at about 0.94. Class weights give about 44.6 and "
               "undersampling about 49.1; dividing the odds back by the weight (or the undersampling rate) brings them to about 1.3 and 2.4.")


def metrics_by_seed(ap, f1):
    fig = style.new_figure(7.4, 4.6)
    style.heading(fig, "Two metrics that disagree about weights", "Each dot is one split; the bar is the mean")
    for pi, (data, title, lo) in enumerate([(ap, "average precision", 0.0), (f1, "F1 at the validation threshold", 0.0)]):
        ax = fig.add_axes([0.13 + pi * 0.46, 0.2, 0.37, 0.58])
        for i, m in enumerate(METHODS):
            v = np.array(data[m])
            ax.scatter(np.full(5, i) + np.linspace(-0.18, 0.18, 5), v, s=22, color=COLOURS[m], zorder=3)
            ax.plot([i - 0.28, i + 0.28], [v.mean()] * 2, color=COLOURS[m], linewidth=2.4)
        ax.set_xticks(range(5))
        ax.set_xticklabels(["plain", "weights", "under", "over", "SMOTE"], fontsize=11, rotation=40, ha="right")
        ax.set_ylim(0.2, 1.0)
        ax.set_title(title, fontsize=12, loc="left")
        ax.grid(axis="y", color=CARD_EDGE)
    style.save(fig, OUT / "imbalance-metrics-by-split.svg", "Average precision and tuned F1 of five methods on five splits",
               "Two dot plots, one dot per split. Average precision: plain 0.775 on average, class weights 0.750, undersampling 0.462, oversampling 0.750, SMOTE 0.752. "
               "F1 at the validation-chosen threshold: plain 0.785, class weights 0.812, undersampling 0.530, oversampling 0.813, SMOTE 0.812. The two metrics disagree about whether weights and resampling help.")


def cost_curve():
    tr, va, te, sc = split(0)
    model = LogisticRegression(max_iter=2000).fit(sc.transform(X[tr]), Y[tr])
    pt = model.predict_proba(sc.transform(X[te]))[:, 1]
    pv = model.predict_proba(sc.transform(X[va]))[:, 1]
    review = 5.0

    def cost(p, rows, thr):
        flagged = p >= thr
        missed = (~flagged) & (Y[rows] == 1)
        return review * flagged.sum() + AMOUNT[rows][missed].sum()

    mean_fraud = AMOUNT[tr][Y[tr] == 1].mean()
    bayes = review / (review + mean_fraud)
    grid = np.unique(np.concatenate([np.linspace(0.001, 0.999, 999), [bayes]]))
    c_va = np.array([cost(pv, va, t) for t in grid])
    c_te = np.array([cost(pt, te, t) for t in grid])
    best = grid[c_va.argmin()]
    nothing = AMOUNT[te][Y[te] == 1].sum()
    fig = style.new_figure(7.4, 4.6)
    style.heading(fig, "The cheapest threshold is far below 0.5", "Plain logistic regression: 5 per flag (assumed) plus the amount of each missed fraud")
    ax = fig.add_axes([0.13, 0.17, 0.83, 0.6])
    ax.plot(grid, c_te, color=BLUE, linewidth=2.2)
    ax.axhline(nothing, color=SUBTLE, linewidth=1.2, linestyle="--")
    ax.text(0.99, nothing * 0.95, f"flag nothing: {nothing:,.0f}", ha="right", va="top", fontsize=11, color=MUTED)
    for t, name, pos in [(0.5, "0.5", (0.56, 8600)), (bayes, "c_fp / (c_fp + c_fn)", (0.12, 10600)), (best, "best on validation", (0.12, 8700))]:
        c = c_te[np.argmin(np.abs(grid - t))]
        ax.scatter([t], [c], color=RED, zorder=4, s=36)
        ax.annotate(f"{name}"+chr(10)+f"{t:.3f}: cost {c:,.0f}", (t, c), xytext=pos, fontsize=10.5, color=INK, arrowprops={"arrowstyle": "-", "color": SUBTLE})
    ax.set_xlabel("threshold on the predicted probability")
    ax.set_ylabel("total cost on the test rows")
    ax.set_ylim(0, nothing * 1.05)
    ax.set_xlim(0, 1)
    style.save(fig, OUT / "imbalance-cost-curve.svg", "Cost against threshold for a fraud model",
               f"Total cost on 56,962 test transactions against the decision threshold for plain logistic regression. The default 0.5 costs {c_te[np.argmin(np.abs(grid - 0.5))]:,.0f}, the threshold "
               f"c_fp/(c_fp+c_fn) = {bayes:.3f} costs {c_te[np.argmin(np.abs(grid - bayes))]:,.0f}, the threshold picked on validation rows ({best:.3f}) costs {c_te[np.argmin(np.abs(grid - best))]:,.0f}, and flagging nothing costs {nothing:,.0f}.")


if __name__ == "__main__":
    ap, f1, seed0 = run_all()
    pr_curves(seed0)
    probabilities(seed0)
    metrics_by_seed(ap, f1)
    cost_curve()
