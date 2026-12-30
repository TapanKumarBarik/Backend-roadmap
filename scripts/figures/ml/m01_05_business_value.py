"""Figures of content/ml/01-ml-foundations-and-evaluation/05-offline-metrics-business-value-and-when-to-abstain.

Needs numpy, matplotlib and scikit-learn. The numbers are computed here with the code of the lesson's programs and checked against two of their captured outputs
(pass r2_diabetes_cost.out.txt first and r5_coverage_curve.out.txt second), so the pictures and the text are the same run.

    python scripts/figures/ml/m01_05_business_value.py r2_diabetes_cost.out.txt r5_coverage_curve.out.txt
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from matplotlib.patches import FancyBboxPatch, Rectangle
from sklearn.datasets import load_diabetes, load_digits
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, RULE, SUBTLE, TINT

OUT = style.ROOT / "content/ml/01-ml-foundations-and-evaluation/05-offline-metrics-business-value-and-when-to-abstain/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"
GREEN = "#3f7d4e"


def canvas(fig, rect):
    ax = fig.add_axes(rect)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis("off")
    return ax


def figure_matrix():
    """The cost matrix of the by-hand example: truth against decision, with the cost in each cell."""
    fig = style.new_figure(7.4, 5.6)
    style.heading(fig, "A cost matrix", "Invented units. Rows: what really happened. Columns: what we decided.")
    ax = canvas(fig, [0.04, 0.03, 0.92, 0.84])
    ax.text(60, 92, "our decision", ha="center", fontsize=13, fontweight="bold", color=INK)
    ax.text(42, 80, "phone", ha="center", va="center", fontsize=12, color=INK)
    ax.text(80, 80, "leave alone", ha="center", va="center", fontsize=12, color=INK)
    cells = [(0, 0, "0", "phoned, needed it", PAPER), (1, 0, "5", "missed: needed it,\nnot phoned", AMBER), (0, 1, "1", "wasted call", TINT), (1, 1, "0", "left alone,\nneeded nothing", PAPER)]
    ax.text(3, 56, "needed the\nfollow-up", ha="left", va="center", fontsize=12, color=INK)
    ax.text(3, 24, "did not need\nit", ha="left", va="center", fontsize=12, color=INK)
    for col, row, cost, note, fill in cells:
        x0, y0 = 24 + col * 38, 62 - row * 36
        ax.add_patch(FancyBboxPatch((x0, y0 - 12), 36, 32, boxstyle="round,pad=0,rounding_size=1.6", facecolor=fill, edgecolor=SUBTLE, linewidth=1.4, zorder=3))
        ax.text(x0 + 18, y0 + 11, cost, ha="center", va="center", fontsize=22, fontweight="bold", color=AMBER_TEXT if cost != "0" else MUTED, zorder=4)
        ax.text(x0 + 18, y0 - 3, note, ha="center", va="center", fontsize=12, color=INK, zorder=4, linespacing=1.2)
    ax.text(50, 4, "break-even chance = 1 / (1 + 5) = 0.167:\nphone when the chance of needing it is above that", ha="center", va="center", fontsize=12, color=MUTED, linespacing=1.3)
    style.save(fig, OUT / "cost-matrix.svg", "A cost matrix: a wasted call costs 1, a missed follow-up costs 5, correct decisions cost 0",
               "A two by two grid. Rows are what really happened (the patient needed the follow-up, or did not); columns are the decision (phone, or leave alone). Phoning a patient who needed it costs 0, "
               "leaving alone one who needed it costs 5, phoning one who did not need it costs 1, and leaving alone one who did not costs 0. The break-even chance is 1 over 1 plus 5, which is 0.167.")


def parse_policies(path):
    out = {}
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        m = re.match(r"(never phone|always phone|threshold 0\.5|threshold 0\.167 \(from the costs\)|threshold chosen on validation rows)\s+([\d.]+)\s+([\d.]+) \+/- ([\d.]+)", line)
        if m:
            out[m.group(1)] = (float(m.group(2)), float(m.group(3)))
    return out


def figure_cost_curve(path):
    data = load_diabetes(scaled=False)
    X, y = data.data, (data.target >= 200).astype(int)
    grid = np.linspace(0.02, 0.98, 49)
    curves, acc05, cost05, costf = [], [], [], []
    for seed in range(30):
        Xa, Xb, ya, yb = train_test_split(X, y, test_size=0.25, random_state=seed, stratify=y)
        p = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(Xa, ya).predict_proba(Xb)[:, 1]
        cost = lambda t: (np.sum((yb == 1) & ~(p >= t)) * 5.0 + np.sum((yb == 0) & (p >= t)) * 1.0) / len(yb)
        curves.append([cost(t) for t in grid])
        cost05.append(cost(0.5))
        costf.append(cost(1 / 6))
    captured = parse_policies(path)
    assert abs(round(np.mean(cost05), 3) - captured["threshold 0.5"][1]) < 1e-9 and abs(round(np.mean(costf), 3) - captured["threshold 0.167 (from the costs)"][1]) < 1e-9, captured
    mean = np.mean(curves, axis=0)
    fig = style.new_figure(7.4, 5.6)
    style.heading(fig, "The threshold that costs least is not 0.5", "Diabetes, 'high' = progression of 200 or more. Mean over 30 splits.")
    ax = fig.add_axes([0.11, 0.13, 0.85, 0.66])
    ax.plot(grid, mean, color=BLUE, linewidth=2.4, zorder=3)
    ax.axhline(1.441, color=RED, linewidth=1.6, linestyle="--")
    ax.text(0.97, 1.441 + 0.03, "never phone: 1.441", ha="right", va="bottom", fontsize=12, color=RED)
    ax.axhline(0.712, color=SUBTLE, linewidth=1.6, linestyle="--")
    ax.text(0.97, 0.712 + 0.03, "always phone: 0.712", ha="right", va="bottom", fontsize=12, color=MUTED)
    for t, label, dy in ((0.5, "threshold 0.5\n0.654", -0.24), (1 / 6, "threshold 1/6\n0.434", -0.28)):
        v = float(np.interp(t, grid, mean))
        ax.scatter([t], [v], s=70, color=AMBER, edgecolor=AMBER_TEXT, zorder=5)
        ax.annotate(label, (t, v), xytext=(t + 0.04, v + dy), fontsize=12, color=AMBER_TEXT, va="center")
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1.65)
    ax.set_xlabel("phone when the model's chance is at least this")
    ax.set_ylabel("cost per patient (invented units)")
    ax.grid(True, axis="y")
    style.save(fig, OUT / "cost-by-threshold.svg", "Cost per patient against the threshold: lowest near 1/6, not at 0.5",
               "A line chart of the mean cost per patient on 30 splits of the diabetes data against the decision threshold. The cost is 0.654 at a threshold of 0.5 and 0.434 at 1/6, the break-even chance "
               "worked out from the cost matrix, and it rises on both sides of the low point. Dashed lines mark the policies of never phoning (1.441) and always phoning (0.712).")


def digits_model():
    digits = load_digits()
    X_train, X_rest, y_train, y_rest = train_test_split(digits.data, digits.target, train_size=300, random_state=0, stratify=digits.target)
    X_val, X_test, y_val, y_test = train_test_split(X_rest, y_rest, train_size=400, random_state=1, stratify=y_rest)
    model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000)).fit(X_train, y_train)

    def conf_right(X, yy):
        chance = model.predict_proba(X)
        return chance.max(axis=1), model.classes_[chance.argmax(axis=1)] == yy

    return conf_right(X_val, y_val), conf_right(X_test, y_test)


def figure_coverage(path):
    _, (conf, right) = digits_model()
    text = Path(path).read_text(encoding="utf-8")
    assert f"accuracy {right.mean():.3f}" in text
    order = np.argsort(-conf)
    covs = np.linspace(0.3, 1.0, 71)
    acc = [right[order[: int(round(c * len(right)))]].mean() for c in covs]
    fig = style.new_figure(7.4, 5.6)
    style.heading(fig, "Answer fewer cases, get more of them right", "Digits, 300 training images; 1,097 test images.")
    ax = fig.add_axes([0.12, 0.13, 0.84, 0.66])
    ax.plot(covs, acc, color=BLUE, linewidth=2.4, zorder=3, label="abstain on the least confident")
    ax.axhline(right.mean(), color=RED, linewidth=1.8, linestyle="--", zorder=2, label="abstain at random")
    for c in (0.9, 0.8, 0.7, 0.6):
        a = right[order[: int(round(c * len(right)))]].mean()
        ax.scatter([c], [a], s=50, color=AMBER, edgecolor=AMBER_TEXT, zorder=4)
        ax.annotate(f"{a:.3f}", (c, a), xytext=(c - 0.015, a - 0.014), fontsize=12, color=AMBER_TEXT, ha="right", va="top")
    ax.set_xlim(1.02, 0.28)
    ax.set_ylim(0.9, 1.01)
    ax.set_xlabel("coverage: the share of cases the model answers")
    ax.set_ylabel("accuracy on the cases it answers")
    ax.grid(True, axis="y")
    ax.legend(loc="lower left", fontsize=12, frameon=False)
    style.save(fig, OUT / "coverage-against-accuracy.svg", "Accuracy on the answered cases rises as coverage falls",
               "A line chart with coverage on the horizontal axis, reversed so that the model answers everything at the left and fewer cases to the right, and accuracy on the answered cases on the vertical axis. "
               "Answering all cases gives 0.928; at 90% coverage 0.971, at 80% 0.989, at 70% 0.996 and at 60% 1.000. A dashed line at 0.928 shows that dropping cases at random changes nothing.")


def figure_review_cost():
    (cv, rv), (ct, rt) = digits_model()
    COST_WRONG, COST_REVIEW, ERR = 10.0, 1.0, 0.01

    def cost(c, r, t):
        answered = c >= t
        return (np.sum(~r[answered]) * COST_WRONG + np.sum(~answered) * (COST_REVIEW + ERR * COST_WRONG)) / len(r)

    grid = np.linspace(0.3, 1.0, 71)
    fig = style.new_figure(7.4, 5.6)
    style.heading(fig, "What sending cases to a person costs", "Wrong answer 10, review 1 (reviewer wrong 1%): invented units.")
    ax = fig.add_axes([0.12, 0.13, 0.84, 0.66])
    ax.plot(grid, [cost(cv, rv, t) for t in grid], color=GREY, linewidth=2.2, label="validation images (400)")
    ax.plot(grid, [cost(ct, rt, t) for t in grid], color=BLUE, linewidth=2.4, label="test images (1,097)")
    ax.axvline(0.89, color=AMBER_TEXT, linewidth=1.6, linestyle="--")
    ax.text(0.885, 0.95, "formula: 0.89", ha="right", va="top", fontsize=12, color=AMBER_TEXT)
    ax.scatter([0.89, 0.74], [cost(ct, rt, 0.89), cost(ct, rt, 0.74)], s=60, color=AMBER, edgecolor=AMBER_TEXT, zorder=5)
    ax.annotate("threshold chosen on\nvalidation: 0.74", (0.74, cost(ct, rt, 0.74)), xytext=(0.5, 0.75), fontsize=12, color=AMBER_TEXT, arrowprops=dict(arrowstyle="-", color=AMBER_TEXT))
    ax.set_xlim(0.3, 1.0)
    ax.set_ylim(0, 1.1)
    ax.set_xlabel("answer alone when confidence is at least this")
    ax.set_ylabel("cost per image")
    ax.grid(True, axis="y")
    ax.legend(loc="lower left", fontsize=12, frameon=False)
    style.save(fig, OUT / "cost-by-confidence-threshold.svg", "Total cost against the confidence threshold: a shallow minimum between answering everything and reviewing everything",
               "A line chart of the cost per digit image against the confidence threshold, for validation images in grey and test images in blue. Cost is highest at the left, where the model answers everything, and "
               "at the right, where every image is reviewed, and lowest in between. The threshold from the formula (0.89) and the one chosen on validation (0.74) are marked and give about the same cost on the test images.")


def figure_by_hand():
    cases = [(0.99, True), (0.97, True), (0.95, True), (0.90, True), (0.80, False), (0.72, True), (0.60, False), (0.55, False)]
    fig = style.new_figure(7.4, 5.4)
    style.heading(fig, "Eight cases, sorted by the model's confidence", "Right answers blue, wrong answers amber. The line is the break-even confidence.")
    ax = fig.add_axes([0.11, 0.14, 0.85, 0.66])
    ax.bar(range(8), [c for c, _ in cases], color=[BLUE if r else AMBER for _, r in cases], edgecolor=[BLUE if r else AMBER_TEXT for _, r in cases], width=0.7, zorder=3)
    for i, (c, r) in enumerate(cases):
        ax.text(i, c + 0.012, f"{c:.2f}", ha="center", fontsize=12, color=INK)
    ax.axhline(0.89, color=RED, linewidth=1.8, linestyle="--", zorder=4)
    ax.text(7.45, 0.905, "0.89", ha="right", va="bottom", fontsize=12, color=RED)
    ax.text(1.5, 1.2, "the model answers\n(4 right)", ha="center", va="center", fontsize=12, color=BLUE, linespacing=1.2)
    ax.text(5.5, 1.2, "a person reviews\n(1 right, 3 wrong)", ha="center", va="center", fontsize=12, color=AMBER_TEXT, linespacing=1.2)
    ax.set_ylim(0, 1.3)
    ax.set_yticks([0, 0.2, 0.4, 0.6, 0.8, 1.0])
    ax.set_xticks(range(8), [str(i + 1) for i in range(8)])
    ax.set_xlabel("case, most confident first")
    ax.set_ylabel("the model's confidence")
    ax.grid(True, axis="y")
    style.save(fig, OUT / "eight-cases-by-confidence.svg", "Eight cases sorted by confidence: the three wrong answers are all below the 0.89 line",
               "A bar chart of eight cases ordered by the model's confidence from 0.99 down to 0.55. Bars for right answers are blue and wrong answers amber. The four most confident cases are all right and above a dashed "
               "line at 0.89, where the model answers on its own. Below the line a person reviews four cases: one the model had right and three it had wrong.")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    figure_matrix()
    figure_cost_curve(sys.argv[1])
    figure_coverage(sys.argv[2])
    figure_review_cost()
    figure_by_hand()
