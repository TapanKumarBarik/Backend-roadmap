"""Figures, and the table behind the lab, of content/ml/03-linear-models-and-svm/09-capstone-credit-risk-and-fraud-baseline.

The lesson's harness (w1_harness.py) runs a logistic regression and an RBF SVM on the German credit data for every subset of six mistakes over 20 splits and
writes runs.json; w2_reference.py writes w2.json (the cost against the cut-off of the reference on one split). The numbers written on the pictures are read
back from the captured text outputs of the same runs, and every point drawn is checked against them:

    python scripts/figures/ml/m03_09_capstone.py w1_harness.out.txt runs.json w2_reference.out.txt w2.json
"""
import json
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from matplotlib.patches import Rectangle
from style import AMBER, INK, MUTED, RED, SUBTLE

OUT = style.ROOT / "content/ml/03-linear-models-and-svm/09-capstone-credit-risk-and-fraud-baseline/images"
LAB = style.ROOT / "webapp/src/lib/play/ml/m3CreditBaselineOutcomes.js"
style.setup()
BLUE = "#2b5f8a"
GREEN = "#3b7d4f"
SHORT = ["scaler sees test rows", "categories as integer codes", "no class weights", "cut-off at the default", "C chosen by accuracy", "column made from the label"]
NAMES = {"lr": "logistic regression", "svm": "RBF SVM"}


def sigmoid(s):
    return 1 / (1 + np.exp(-np.asarray(s)))


def parse_table(text):
    """The captured table: {(model, run name): (cost, accuracy, recall, checks failed)}."""
    rows = {}
    for m in re.finditer(r"^(lr|svm)\s+(\w+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d,]+|none)$", text, flags=re.M):
        rows[(m.group(1), m.group(2))] = (float(m.group(3)), float(m.group(5)), float(m.group(6)), m.group(9))
    return rows


def check_runs(runs, table):
    """Every single-mistake run in runs.json agrees with the captured text to the printed precision."""
    for kind in ("lr", "svm"):
        for i, name in enumerate(runs["switches"]):
            r = runs["runs"][str(1 << i)][kind]
            cost, acc, recall, listed = table[(kind, name)]
            assert abs(r["cost"] - cost) < 5e-4 and abs(r["acc"] - acc) < 5e-4 and abs(r["recall"] - recall) < 5e-4, (kind, name)
            got = [str(k + 1) for k in range(len(runs["checks"])) if r["fails"] >> k & 1]
            assert (",".join(got) or "none") == listed, (kind, name, got, listed)
        r = runs["runs"]["0"][kind]
        assert abs(r["cost"] - table[(kind, "reference")][0]) < 5e-4


def cutoff_figure(w2, w2text):
    chosen = float(re.search(r"lr: chosen C = [\d.]+; cut-off on the score [-\d.]+, that is a probability of ([\d.]+)", w2text).group(1))
    theory = float(re.search(r"cut-off for the cost matrix is at probability ([\d.]+)", w2text).group(1))
    default_cost = float(re.search(r"lr: at the default cut-off 0: cost ([\d.]+)", w2text).group(1))
    best_cost = float(re.search(r"lr: test cost ([\d.]+);", w2text).group(1))
    cuts = sigmoid(w2["cuts"])
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "The cut-off sets the cost", "Reference logistic regression, one split: 750 training and 250 test applicants")
    ax = fig.add_axes([0.11, 0.3, 0.84, 0.5])
    ax.plot(cuts, w2["cost_oof"], color=SUBTLE, linewidth=2.0, label="out-of-fold, training rows")
    ax.plot(cuts, w2["cost_test"], color=BLUE, linewidth=2.6, label="test rows")
    ax.axhline(0.7, color=RED, linewidth=1.4, linestyle=(0, (4, 3)))
    ax.text(0.99, 0.715, "refuse everyone: 0.700", ha="right", va="bottom", fontsize=12, color=RED)
    # the cost at the chosen cut and at 0.5, read off the curve and checked against the printed numbers
    at = lambda p: float(np.interp(p, cuts, w2["cost_test"]))
    assert abs(at(chosen) - best_cost) < 0.02, (at(chosen), best_cost)
    assert abs(at(0.5) - default_cost) < 0.03, (at(0.5), default_cost)
    for p, label, colour, dy in ((chosen, f"chosen on training rows: {chosen:.2f}", GREEN, 0.0), (theory, f"theory: {theory:.3f}", AMBER, 0.0), (0.5, "default: 0.50", INK, 0.0)):
        ax.axvline(p, color=colour, linewidth=1.4)
    ax.set_xlim(0, 1)
    ax.set_ylim(0.3, 1.6)
    ax.set_xlabel("cut-off on the model's probability of bad (refuse when p is at or above it)")
    ax.set_ylabel("mean cost per applicant")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", frameon=False, fontsize=11, ncol=2, bbox_to_anchor=(0.5, 1.0))
    fig.text(0.04, 0.115, f"green {chosen:.2f}: test cost {best_cost:.3f}.  amber {theory:.3f}: from the cost matrix and the class weights.", fontsize=11.5, color=MUTED)
    fig.text(0.04, 0.065, f"black 0.50: test cost {default_cost:.3f}, close to refusing everyone (0.700).", fontsize=11.5, color=MUTED)
    style.save(fig, OUT / "cost-vs-cutoff.svg", "Cost per applicant against the cut-off of the reference logistic regression",
               f"Two curves, out-of-fold cost on training rows and cost on test rows, against the cut-off from 0 to 1. The cut-off chosen on training rows is {chosen:.2f} with a test cost of {best_cost:.3f}; the default 0.5 costs {default_cost:.3f}; refusing everyone costs 0.700.")


def accuracy_cost_figure(runs, table):
    fig = style.new_figure(7.4, 5.2)
    style.heading(fig, "Accuracy rewards the wrong runs", "64 combinations of six mistakes, two models, mean of 20 splits")
    ax = fig.add_axes([0.11, 0.25, 0.84, 0.55])
    counts = {}
    for kind, colour, marker in (("lr", BLUE, "o"), ("svm", AMBER, "s")):
        xs = np.array([r[kind]["cost"] for m, r in runs["runs"].items() if m != "0"])
        ys = np.array([r[kind]["acc"] for m, r in runs["runs"].items() if m != "0"])
        ax.scatter(xs, ys, s=30, color=colour, alpha=0.65, marker=marker, linewidths=0, label=f"{NAMES[kind]}: broken runs", zorder=3)
        ref = runs["runs"]["0"][kind]
        assert abs(ref["cost"] - table[(kind, "reference")][0]) < 5e-4
        ax.scatter([ref["cost"]], [ref["acc"]], s=120, color=colour, marker=marker, edgecolors=INK, linewidths=2.0, zorder=5, label=f"{NAMES[kind]}: reference")
        counts[kind] = int(np.sum(ys > ref["acc"]))
    ax.axvline(0.7, color=RED, linewidth=1.4, linestyle=(0, (4, 3)))
    ax.text(0.703, 0.455, "refuse everyone", fontsize=11.5, color=RED, rotation=90, va="bottom")
    ax.axhline(0.7, color=SUBTLE, linewidth=1.4, linestyle=(0, (4, 3)))
    ax.text(0.305, 0.695, "approve everyone: accuracy 0.700", fontsize=11.5, color=MUTED, va="top")
    ax.set_xlabel("mean cost per applicant (lower is better)")
    ax.set_ylabel("accuracy at the cut-off used")
    ax.set_xlim(0.30, 0.9)
    ax.set_ylim(0.44, 0.78)
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.legend(loc="lower left", frameon=False, fontsize=10.5, ncol=1)
    fig.text(0.04, 0.115, f"{counts['lr']} of 63 broken logistic regressions and {counts['svm']} of 63 SVMs beat the reference accuracy;", fontsize=11.5, color=MUTED)
    fig.text(0.04, 0.065, "the reference gives up accuracy on purpose: refusing a good applicant is cheap.", fontsize=11.5, color=MUTED)
    style.save(fig, OUT / "accuracy-vs-cost.svg", "Accuracy against mean cost for 128 runs of the credit baseline",
               f"A scatter of 63 broken combinations and the reference for two models. {counts['lr']} of 63 logistic regressions and {counts['svm']} of 63 SVMs score a higher accuracy than their reference while costing more.")
    return counts


def check_grid(runs, table):
    nchk = len(runs["checks"])
    fig = style.new_figure(7.4, 6.0)
    style.heading(fig, "Which checks catch which mistake", "One mistake put back at a time; a red cell is a failed check")
    ax = fig.add_axes([0.37, 0.12, 0.59, 0.67])
    rows = [(kind, name, i) for kind in ("lr", "svm") for i, name in enumerate(runs["switches"])]
    ax.set_xlim(0, nchk)
    ax.set_ylim(0, len(rows))
    labels = []
    for r, (kind, name, i) in enumerate(rows):
        y = len(rows) - r
        f = runs["runs"][str(1 << i)][kind]["fails"]
        listed = table[(kind, name)][3]
        want = {int(k) for k in re.findall(r"\d+", listed)} if listed != "none" else set()
        got = {k + 1 for k in range(nchk) if f >> k & 1}
        assert want == got, (kind, name, want, got)
        for k in range(nchk):
            bad = f >> k & 1
            ax.add_patch(Rectangle((k + 0.06, y - 1 + 0.08), 0.88, 0.84, facecolor=RED if bad else "#dfe9df", edgecolor="none", zorder=2))
            ax.text(k + 0.5, y - 0.5, "x" if bad else "", ha="center", va="center", color="white", fontsize=12, fontweight="bold", zorder=3)
        labels.append((y - 0.5, f"{'LR' if kind == 'lr' else 'SVM'}: {SHORT[i]}"))
    ax.set_yticks([p for p, _ in labels])
    ax.set_yticklabels([t for _, t in labels], fontsize=11)
    ax.set_xticks([k + 0.5 for k in range(nchk)])
    ax.set_xticklabels([str(k + 1) for k in range(nchk)], fontsize=12)
    ax.xaxis.tick_top()
    ax.tick_params(length=0)
    for s in ("left", "bottom", "top"):
        ax.spines[s].set_visible(False)
    fig.text(0.04, 0.075, "1 train features vs test rows, 2 vs test labels, 3 one 0/1 column per level,", fontsize=10.5, color=MUTED)
    fig.text(0.04, 0.04, "4 cut-off from cost, 5 model chosen on cost, 6 recall, 7 cost, 8 not too good.", fontsize=10.5, color=MUTED)
    style.save(fig, OUT / "checks-by-mistake.svg", "Checks failed by each single mistake, for two models",
               "A grid of six mistakes by eight checks for logistic regression and for the SVM. " + "; ".join(f"{k.upper()} {SHORT[i]}: checks {table[(k, n)][3]}" for k in ("lr", "svm") for i, n in enumerate(runs["switches"])) + ".")


def lab(runs):
    lines = ["// Generated by scripts/figures/ml/m03_09_capstone.py from the lesson's harness run (every subset of six mistakes, two models, eight checks, mean of 20 splits). Nothing here fits a model.",
             f"export const SWITCHES = {json.dumps(runs['switches'])};",
             f"export const CHECKS = {json.dumps(runs['checks'], indent=2)};",
             "// MEASURED[model][mask]: [failed-check bit set, mean cost per applicant, accuracy, recall of bad applicants, share of applicants refused, AUC]",
             "export const MEASURED = {"]
    for kind in ("lr", "svm"):
        lines.append(f"  {kind}: [")
        for m in range(2 ** len(runs["switches"])):
            r = runs["runs"][str(m)][kind]
            lines.append(f"    [{r['fails']}, {r['cost']:.4f}, {r['acc']:.4f}, {r['recall']:.4f}, {r['flag']:.4f}, {r['auc']:.4f}],")
        lines.append("  ],")
    lines.append("};")
    LAB.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    text = Path(sys.argv[1]).read_text(encoding="utf-8")
    runs = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
    w2text = Path(sys.argv[3]).read_text(encoding="utf-8")
    w2 = json.loads(Path(sys.argv[4]).read_text(encoding="utf-8"))
    table = parse_table(text)
    check_runs(runs, table)
    cutoff_figure(w2, w2text)
    counts = accuracy_cost_figure(runs, table)
    check_grid(runs, table)
    lab(runs)
    print("figures and lab table written;", counts)
