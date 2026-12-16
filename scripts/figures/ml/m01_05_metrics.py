"""Figures of content/ml/01-ml-foundations-and-evaluation/05-evaluation-metrics-regression-and-classification.

Needs numpy, matplotlib and scikit-learn. The numbers written on the pictures are read from the captured output of the lesson's programs, so the picture and the text are the same run:

    python scripts/figures/ml/m01_05_metrics.py p1_ladder.out.txt w4_multiclass.out.txt w5_prevalence.out.txt [scores share base multiclass]
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from style import AMBER, INK, MUTED, RED

OUT = style.ROOT / "content/ml/01-ml-foundations-and-evaluation/05-evaluation-metrics-regression-and-classification/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"
GREEN = "#3b7d4f"


def need(text, pattern):
    m = re.search(pattern, text)
    if not m:
        raise SystemExit(f"not found in the captured output: {pattern}")
    return m.groups()


def scores():
    X, t = load_breast_cancer(return_X_y=True)
    y = (t == 0).astype(int)
    model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))
    p = cross_val_predict(model, X, y, cv=StratifiedKFold(5, shuffle=True, random_state=0), method="predict_proba")[:, 1]
    return np.round(p, 4), y


def histogram(p1):
    text = Path(p1).read_text(encoding="utf-8")
    c05 = [int(v) for v in need(text, r"threshold 0\.50: caught (\d+), missed (\d+), false alarms (\d+), correct benign (\d+)")]
    c11 = [int(v) for v in need(text, r"threshold 0\.11: caught (\d+), missed (\d+), false alarms (\d+), correct benign (\d+)")]
    p, y = scores()
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "What a threshold does to 569 tumours", "Cross-validated probability of malignant from a logistic regression")
    ax = fig.add_axes([0.11, 0.3, 0.84, 0.47])
    bins = np.linspace(0, 1, 21)
    ax.hist([p[y == 0], p[y == 1]], bins=bins, color=[GREY, AMBER], label=["benign (357)", "malignant (212)"], zorder=3)
    ax.set_yscale("log")
    ax.set_ylim(0.8, 600)
    ax.axvline(0.5, color=RED, linewidth=1.8, zorder=4)
    ax.axvline(0.11, color=INK, linewidth=1.8, linestyle=(0, (4, 3)), zorder=4)
    ax.text(0.515, 150, "0.50", color=RED, fontsize=12, va="bottom")
    ax.text(0.125, 150, "0.11", color=INK, fontsize=12, va="bottom")
    ax.set_xlabel("probability of malignant")
    ax.set_ylabel("tumours (log scale)")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", frameon=False, fontsize=12, ncol=2, bbox_to_anchor=(0.5, 1.25))
    fig.text(0.04, 0.115, f"At 0.50: {c05[0]} caught, {c05[1]} missed, {c05[2]} false alarms. At 0.11, the cheapest", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, f"threshold when a miss costs 10: {c11[0]} caught, {c11[1]} missed, {c11[2]} false alarms.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "score-histogram-thresholds.svg", "Scores of benign and malignant tumours with two thresholds",
               f"Histogram, on a logarithmic count axis, of the cross-validated probability of malignant for 357 benign and 212 malignant tumours, with thresholds at 0.50 and 0.11. At 0.50 the counts are {c05[0]} caught, {c05[1]} missed and {c05[2]} false alarms; at 0.11, {c11[0]} caught, {c11[1]} missed and {c11[2]} false alarms.")


def share_curve(p1):
    text = Path(p1).read_text(encoding="utf-8")
    r5, f5 = (float(v) for v in need(text, r"at 0\.5: recall ([\d.]+), false alarm rate ([\d.]+)"))
    r1, f1 = (float(v) for v in need(text, r"at 0\.1: recall ([\d.]+), false alarm rate ([\d.]+)"))
    shares = {float(a.strip("%")) / 100: float(b) for a, b in re.findall(r"malignant share\s+([\d.]+%): precision at 0\.5 = ([\d.]+)", text)}
    xs = np.logspace(-3, np.log10(0.5), 100)
    fig = style.new_figure(7.4, 5.4)
    style.heading(fig, "Precision falls as malignant tumours get rarer", "Same classifier, same recall and false alarm rate; only the mix changes")
    ax = fig.add_axes([0.12, 0.34, 0.83, 0.45])
    for r, f, colour, label in ((r5, f5, RED, "threshold 0.5"), (r1, f1, BLUE, "threshold 0.1")):
        ax.plot(xs, r * xs / (r * xs + f * (1 - xs)), color=colour, linewidth=2.2, label=f"{label} (recall {r:.3f}, false alarm rate {f:.3f})")
    for share, prec in shares.items():
        ax.scatter([share], [prec], s=40, color=RED, zorder=5)
        ax.annotate(f"{prec:.3f}", (share, prec), textcoords="offset points", xytext=((-8, -18) if share > 0.2 else (6, -16)), ha=("right" if share > 0.2 else "left"), fontsize=12, color=INK)
    ax.set_xscale("log")
    ax.set_xticks([0.001, 0.01, 0.1, 0.5])
    ax.set_xticklabels(["0.1%", "1%", "10%", "50%"])
    ax.set_ylim(0, 1.05)
    ax.set_xlabel("share of the people tested who are malignant")
    ax.set_ylabel("precision")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", frameon=False, fontsize=12, bbox_to_anchor=(0.5, -0.2))
    fig.text(0.04, 0.115, "Dots: precision at threshold 0.5 for 37.3%, 10% and 1% malignant.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "Recall and the false alarm rate do not move; the mix of cases does.", fontsize=12, color=MUTED)
    ps = sorted(shares.items())
    style.save(fig, OUT / "precision-by-base-rate.svg", "Precision of a fixed classifier against the share of malignant tumours",
               f"Two curves of precision against the malignant share on a logarithmic axis, for threshold 0.5 (recall {r5:.3f}, false alarm rate {f5:.3f}) and threshold 0.1 (recall {r1:.3f}, false alarm rate {f1:.3f}). At threshold 0.5 precision is "
               + ", ".join(f"{p:.3f} at {s:.1%}" for s, p in reversed(ps)) + ".")


def base_rates(p5):
    text = Path(p5).read_text(encoding="utf-8")
    rows = re.findall(r"^\s*([\d.]+)%\s+(\d+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)$", text, flags=re.M)
    assert len(rows) == 4
    t = np.array([[float(v) for v in r] for r in rows])
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "Real data, thinned: three metrics as positives get rare", "Breast cancer scores, malignant tumours removed at random; mean of 200 draws")
    ax = fig.add_axes([0.12, 0.27, 0.83, 0.5])
    xs = np.arange(4)
    for col, colour, label, marker in ((2, BLUE, "ROC AUC", "o"), (3, AMBER, "average precision", "s"), (4, RED, "precision at recall 0.9", "^")):
        ax.plot(xs, t[:, col], color=colour, marker=marker, linewidth=2, markersize=7, label=label)
        ax.annotate(f"{t[-1, col]:.3f}", (3, t[-1, col]), textcoords="offset points", xytext=(8, -4), fontsize=12, color=colour)
    ax.set_xticks(xs)
    ax.set_xticklabels([f"{r:.1f}%\n({int(n)} malignant)" for r, n in zip(t[:, 0], t[:, 1])])
    ax.set_xlim(-0.3, 3.6)
    ax.set_ylim(0.8, 1.02)
    ax.set_ylabel("score (axis starts at 0.8)")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="lower left", frameon=False, fontsize=12)
    fig.text(0.04, 0.115, "ROC AUC does not move. Precision at a fixed recall does, and the cost of that is", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "false alarms for every real case: 0.00, 0.01, 0.04 and 0.18 in the four rows.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "real-base-rates.svg", "ROC AUC, average precision and precision at recall 0.9 as malignant tumours become rarer",
               f"Three lines over malignant shares of {t[0, 0]:.1f}%, {t[1, 0]:.1f}%, {t[2, 0]:.1f}% and {t[3, 0]:.1f}%. ROC AUC stays at {t[0, 2]:.3f}; average precision falls from {t[0, 3]:.3f} to {t[3, 3]:.3f}; precision at recall 0.9 falls from {t[0, 4]:.3f} to {t[3, 4]:.3f}. The axis starts at 0.8.")


def multiclass(p4):
    text = Path(p4).read_text(encoding="utf-8")
    good_part, broken_part = text.split("always called cultivar 1:")
    def read(part):
        d = {}
        for label, key in (("accuracy", r"accuracy ([\d.]+)\n"), ("F1, micro", r"F1, micro ([\d.]+)"), ("F1, macro", r"F1, macro ([\d.]+)"), ("F1, weighted", r"F1, weighted ([\d.]+)"), ("balanced accuracy", r"balanced accuracy ([\d.]+)")):
            d[label] = float(need(part, key)[0])
        return d
    good, broken = read(good_part.split("confusion matrix")[-1].split("\n\n")[-1] if False else good_part), read(broken_part)
    names = list(good)
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "One rare class, five ways to summarise", "Wine data, third cultivar cut to 8 of 138 wines")
    ax = fig.add_axes([0.1, 0.27, 0.86, 0.5])
    x = np.arange(len(names))
    for k, (d, colour, label) in enumerate(((good, BLUE, "the model's predictions"), (broken, RED, "rare class always called cultivar 1"))):
        vals = [d[n] for n in names]
        ax.bar(x + (k - 0.5) * 0.38, vals, width=0.36, color=colour, zorder=3, label=label)
        for xi, v in zip(x + (k - 0.5) * 0.38, vals):
            ax.text(xi, v + 0.012, f"{v:.3f}", ha="center", va="bottom", fontsize=12, color=INK, rotation=0)
    ax.set_xticks(x)
    ax.set_xticklabels(["accuracy", "F1\nmicro", "F1\nmacro", "F1\nweighted", "balanced\naccuracy"])
    ax.set_ylim(0, 1.75)
    ax.set_yticks([0, 0.5, 1.0])
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", frameon=False, fontsize=12, ncol=1)
    fig.text(0.04, 0.115, "Ignoring the rare class costs accuracy and weighted F1 little, and macro F1 and", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "balanced accuracy a great deal.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "multiclass-averages.svg", "Accuracy, micro, macro and weighted F1 and balanced accuracy with and without the rare class",
               "Grouped bars for the model's predictions and for the same predictions with the rare class always called cultivar 1. "
               + "; ".join(f"{n}: {good[n]:.3f} and {broken[n]:.3f}" for n in names) + ".")


if __name__ == "__main__":
    p1, p4, p5 = sys.argv[1:4]
    which = set(sys.argv[4:]) or {"scores", "share", "base", "multiclass"}
    if "scores" in which:
        histogram(p1)
    if "share" in which:
        share_curve(p1)
    if "base" in which:
        base_rates(p5)
    if "multiclass" in which:
        multiclass(p4)
