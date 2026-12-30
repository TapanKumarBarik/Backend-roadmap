"""Figures of content/ml/05-feature-engineering-and-feature-stores/07-labels-annotation-active-learning-and-weak-supervision.

Needs numpy and matplotlib (and scikit-learn for the learning-curve figure). The numbers on the pictures are read from the captured outputs of the lesson's
programs, so the pictures and the text are one run. Pass the work folder that holds the programs and their *.out.txt files:

    python scripts/figures/ml/m05_07_labels.py <work folder>

The learning-curve figure needs every point of the curve, which the program does not print, so that one program is run again here and its printed text is
compared with the captured output (the script stops if they differ).
"""
import contextlib
import io
import re
import runpy
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, RULE, SUBTLE, TINT

OUT = style.ROOT / "content/ml/05-feature-engineering-and-feature-stores/07-labels-annotation-active-learning-and-weak-supervision/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#8a9099"
GREEN = "#2f7d4f"
FOLDER = Path(sys.argv[1])


def text_of(name):
    return (FOLDER / f"{name}.out.txt").read_text(encoding="utf-8")


def numbers(line):
    return [float(x) for x in re.findall(r"[-+]?\d*\.\d+|\d+", line.replace("%", ""))]


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_agreement():
    """Percent agreement and kappa for six simulated pairs of annotators."""
    rows = []
    for line in text_of("simulated_annotators").splitlines()[1:7]:
        share, flip_a, flip_b, agree, kappa = numbers(line)
        rows.append((share, flip_a, agree, kappa))
    fig = style.new_figure(7.4, 5.6)
    style.heading(fig, "The same agreement, a very different kappa", "Simulated annotators with known error rates (20,000 items each).")
    ax = fig.add_axes([0.40, 0.14, 0.55, 0.68])
    for i, (share, flip, agree, kappa) in enumerate(rows):
        y = len(rows) - 1 - i
        ax.plot([kappa, agree], [y, y], color=RULE, linewidth=3, zorder=1, solid_capstyle="butt")
        ax.scatter([agree], [y], s=110, color=BLUE, zorder=3)
        ax.scatter([kappa], [y], s=110, color=AMBER, zorder=3, edgecolor=AMBER_TEXT, linewidth=1)
        ax.text(kappa - 0.025, y, f"{kappa:.2f}", ha="right", va="center", fontsize=12, color=AMBER_TEXT)
        ax.text(agree + 0.025, y, f"{agree:.2f}", ha="left", va="center", fontsize=12, color=BLUE)
    ax.set_yticks(range(len(rows)))
    ax.set_yticklabels([f"{int(s * 100)}% toxic, {int(f * 100)}% flips" for s, f, _, _ in rows][::-1])
    ax.set_xlim(0, 1.12)
    ax.set_ylim(-0.6, len(rows) - 0.4)
    ax.set_xticks([0, 0.25, 0.5, 0.75, 1.0])
    ax.grid(axis="x")
    ax.set_axisbelow(True)
    ax.spines["left"].set_visible(False)
    ax.tick_params(axis="y", length=0)
    fig.text(0.40, 0.05, "blue: percent agreement      amber: Cohen's kappa", fontsize=12, color=MUTED)
    style.save(fig, OUT / "same-agreement-different-kappa.svg", "Percent agreement and kappa for six simulated annotator pairs",
               "A dot plot. For six pairs of annotators the blue dot is the share of items they agree on and the amber dot is Cohen's kappa. With half the items toxic and 5% flips, agreement is 0.91 and kappa 0.81. With 5% toxic and 5% flips the agreement is the same 0.91 and kappa falls to 0.45; with 2% toxic it falls to 0.26.")


def figure_noise():
    """Test accuracy against the share of wrong training labels, three models."""
    lines = text_of("label_noise_cost").splitlines()
    rates = [0, 10, 20, 30, 40, 50]
    series = {}
    for line in lines:
        for name in ("logistic regression", "one deep tree", "random forest (100 trees)"):
            if line.startswith(name):
                series[name] = numbers(line[len(name):])
    assert all(len(v) == 6 for v in series.values()), series
    fig = style.new_figure(7.4, 5.4)
    style.heading(fig, "What wrong training labels cost", "Digits, 10 splits, scored on true test labels. Wrong labels are random.")
    ax = fig.add_axes([0.13, 0.16, 0.80, 0.64])
    colours = {"logistic regression": BLUE, "one deep tree": RED, "random forest (100 trees)": GREEN}
    short = {"logistic regression": "logistic", "one deep tree": "one tree", "random forest (100 trees)": "forest"}
    for name, vals in series.items():
        ax.plot(rates, vals, color=colours[name], linewidth=2.6, marker="o", markersize=7, zorder=3)
        ax.text(rates[-1] + 2, vals[-1], f"{short[name]} {vals[-1]:.3f}", va="center", fontsize=12, color=colours[name], fontweight="bold")
    ax.set_xlim(-2, 82)
    ax.set_ylim(0.3, 1.02)
    ax.set_xlabel("share of training labels that are wrong (%)")
    ax.set_ylabel("test accuracy")
    ax.set_xticks(rates)
    ax.grid(axis="y")
    ax.set_axisbelow(True)
    style.save(fig, OUT / "wrong-labels-cost.svg", "Test accuracy against the share of wrong training labels",
               "Three lines over 0 to 50 percent wrong training labels on the digits data. The random forest stays near 0.97 until 20 percent wrong and is 0.876 at 50 percent. Logistic regression falls from 0.966 to 0.745. One deep tree falls from 0.839 to 0.411.")


def figure_active():
    """The learning curves of random and uncertainty sampling: re-run the program, check it against the captured text, draw every point."""
    buffer = io.StringIO()
    with contextlib.redirect_stdout(buffer):
        ns = runpy.run_path(str(FOLDER / "active_learning.py"))
    assert buffer.getvalue().strip() == text_of("active_learning").strip(), "active_learning.py no longer prints the captured output"
    sizes, res = ns["sizes"], ns["results"]
    fig = style.new_figure(7.4, 5.4)
    style.heading(fig, "Buying labels: random against uncertain", "Digits, logistic regression, mean of 30 repeats. A simulation.")
    ax = fig.add_axes([0.13, 0.16, 0.80, 0.64])
    for key, colour, label in (("random", GREY, "random"), ("uncertain", BLUE, "uncertain")):
        mean = res[key].mean(axis=0)
        se = res[key].std(axis=0, ddof=1) / np.sqrt(res[key].shape[0])
        ax.fill_between(sizes, mean - 2 * se, mean + 2 * se, color=colour, alpha=0.22, linewidth=0)
        ax.plot(sizes, mean, color=colour, linewidth=2.6, zorder=3)
        ax.text(sizes[-1] + 6, mean[-1] + (0.006 if key == "uncertain" else -0.006), f"{label} {mean[-1]:.3f}", va="bottom" if key == "uncertain" else "top", fontsize=12, color=colour, fontweight="bold")
    ax.set_xlim(15, 415)
    ax.set_ylim(0.5, 1.0)
    ax.set_xlabel("labels bought (the first 20 are the same for both)")
    ax.set_ylabel("accuracy on 719 held-out images")
    ax.grid(axis="y")
    ax.set_axisbelow(True)
    style.save(fig, OUT / "learning-curves.svg", "Learning curves for random and uncertainty sampling",
               "Two curves of accuracy against the number of labels bought. Both start at 0.57 with 20 labels. Random sampling reaches 0.935 at 300 labels, uncertainty sampling 0.964. Below about 100 labels the two curves are indistinguishable or random is slightly ahead.")


def figure_weak():
    """Test accuracy by the kind of label, for three sizes of true-labelled set."""
    lines = [l for l in text_of("weak_real").splitlines() if re.match(r"^(10|20|50)\s{5,}\d", l)]
    assert len(lines) == 3, lines
    data = [numbers(l) for l in lines]                     # n_true, true only, majority, weighted, weighted+true, all
    fig = style.new_figure(7.4, 5.4)
    style.heading(fig, "Rules of thumb as labels, against a few true labels", "Breast tumour data, logistic regression, mean of 20 splits.")
    ax = fig.add_axes([0.24, 0.20, 0.71, 0.60])
    colours = [BLUE, AMBER, RED]
    names = ["true labels only", "majority vote of 8 rules", "weighted vote of 8 rules"]
    for i, (n_true, only, majority, weighted, _, full) in enumerate(data):
        y = len(data) - 1 - i
        vals = (only, majority, weighted)
        ax.plot([min(vals), max(vals)], [y, y], color=RULE, linewidth=3, zorder=1, solid_capstyle="butt")
        for v, c, dy in zip(vals, colours, (0.26, 0.26, 0.26)):
            ax.scatter([v], [y], s=110, color=c, zorder=3)
            ax.text(v, y + dy, f"{v:.3f}", ha="center", va="bottom", fontsize=12, color=c)
    full = data[0][5]
    ax.axvline(full, color=GREEN, linewidth=2, linestyle=(0, (4, 3)), zorder=2)
    ax.text(full - 0.002, 2.52, f"all 398 true labels\n{full:.3f}", ha="right", va="top", fontsize=12, color=GREEN)
    ax.set_yticks(range(3))
    ax.set_yticklabels([f"{int(d[0])} true labels" for d in data][::-1])
    ax.set_ylim(-0.5, 2.6)
    ax.set_xlim(0.90, 0.98)
    ax.set_xlabel("test accuracy")
    ax.grid(axis="x")
    ax.set_axisbelow(True)
    ax.spines["left"].set_visible(False)
    ax.tick_params(axis="y", length=0)
    for j, (g, c) in enumerate(zip(names, colours)):
        fig.text(0.04 + [0, 0.27, 0.62][j], 0.045, "\u25cf " + g, fontsize=12, color=c)
    style.save(fig, OUT / "weak-labels-against-true-labels.svg", "Weak labels against a few true labels",
               "A dot plot of test accuracy for three sizes of true-labelled set. With 10 true labels the majority vote of eight rules (0.927) beats the true labels alone (0.918). With 20 and 50 true labels the true labels alone (0.940 and 0.955) beat both vote labels (0.927 and 0.915 to 0.919). A dashed line marks 0.974, the accuracy with all 398 true labels.")


def figure_self_training():
    """Difference between self-training and the supervised model, with its standard error, for six settings."""
    rows = []
    for line in text_of("self_training").splitlines():
        m = re.match(r"^(digits|overlapping)\s+(\d+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([-+][\d.]+)\s+([\d.]+)", line)
        if m:
            rows.append((m.group(1), int(m.group(2)), float(m.group(3)), float(m.group(6)), float(m.group(7))))
    assert len(rows) == 6, rows
    fig = style.new_figure(7.4, 5.6)
    style.heading(fig, "Self-training: sometimes up, sometimes down", "Change in test accuracy against the same model without it (mean of 40 repeats).")
    ax = fig.add_axes([0.40, 0.14, 0.55, 0.68])
    for i, (name, n_lab, thr, diff, se) in enumerate(rows):
        y = len(rows) - 1 - i
        colour = GREEN if diff > 0 else RED
        ax.plot([diff - 2 * se, diff + 2 * se], [y, y], color=colour, linewidth=3, zorder=2)
        ax.scatter([diff], [y], s=100, color=colour, zorder=3)
        ax.text(diff + (0.012 if diff > 0 else -0.012), y + 0.28, f"{diff:+.3f}", ha="left" if diff > 0 else "right", va="center", fontsize=12, color=colour)
    ax.axvline(0, color=INK, linewidth=1.2, zorder=1)
    ax.set_yticks(range(len(rows)))
    ax.set_yticklabels([f"{n}, {k} labels, cut {t:.1f}" for n, k, t, _, _ in rows][::-1])
    ax.set_xlim(-0.11, 0.07)
    ax.set_ylim(-0.6, len(rows) - 0.4)
    ax.grid(axis="x")
    ax.set_axisbelow(True)
    ax.spines["left"].set_visible(False)
    ax.tick_params(axis="y", length=0)
    ax.set_xlabel("change in accuracy (bar: two standard errors)")
    style.save(fig, OUT / "self-training-change.svg", "Change in accuracy from self-training, six settings",
               "A dot plot of the change in test accuracy from self-training for six settings. On the digits data with 20 labels and a 0.9 confidence cut it is down 0.077; with a 0.5 cut it is up 0.042; with 100 labels up 0.026. On the overlapping clouds it is down in all three settings, by 0.007 to 0.027.")


if __name__ == "__main__":
    figure_agreement()
    figure_noise()
    figure_active()
    figure_weak()
    figure_self_training()
