"""Figures, and the table behind the lab, of content/ml/02-math-for-machine-learning/09-capstone-gradient-descent-from-scratch.

The lesson's harness (w1_harness.py in the lesson) trains the reference Adam on the breast cancer data for every subset of six mistakes and writes its runs
to a JSON file. The numbers written on the pictures are read from the captured text output of the same run, and every curve drawn is checked against them:

    python scripts/figures/ml/m02_09_capstone.py w1_harness.out.txt runs.json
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

OUT = style.ROOT / "content/ml/02-math-for-machine-learning/09-capstone-gradient-descent-from-scratch/images"
LAB = style.ROOT / "webapp/src/lib/play/ml/m2OptimizerCapstoneOutcomes.js"
style.setup()
BLUE = "#2b5f8a"
GREEN = "#3b7d4f"
GREY = "#8a9099"
SHORT = ["unscaled features", "lr 20 times too big", "gradient sign flipped", "loss summed, not mean", "no bias correction", "rows sorted by label"]


def parse(text, runs):
    ref = re.search(r"reference: final train loss ([\d.]+), held-out accuracy ([\d.]+)", text)
    rows = {}
    for name in runs["switches"]:
        m = re.search(rf"^{name}\s+([\d.e+]+)\s+([\d.e+]+)\s+([\d.]+)\s+(.*)$", text, flags=re.M)
        rows[name] = (float(m.group(1)), float(m.group(3)), m.group(4).strip())
    return float(ref.group(1)), float(ref.group(2)), rows


def single(runs, name):
    return runs["runs"][str(1 << runs["switches"].index(name))]


def curves(runs, ref_loss, rows):
    fig = style.new_figure(7.4, 5.4)
    style.heading(fig, "Training loss with one mistake put back", "Mini-batch Adam, logistic regression, 426 tumours, 60 epochs")
    ax = fig.add_axes([0.11, 0.33, 0.84, 0.44])
    ref = runs["runs"]["0"]["curve"]
    assert abs(ref[-1] - ref_loss) < 6e-5
    ep = np.arange(len(ref))
    colours = [RED, AMBER, "#6b3fa0", GREEN, BLUE, GREY]
    for name, label, c in zip(runs["switches"], SHORT, colours):
        cv = single(runs, name)["curve"]
        assert abs(cv[-1] - rows[name][0]) <= max(6e-5, 6e-4 * rows[name][0]), (name, cv[-1], rows[name][0])
        ax.plot(ep, np.clip(cv, 1e-3, 1e3), color=c, linewidth=1.8, label=f"{label}: {cv[-1]:.3g}")
    ax.plot(ep, ref, color=INK, linewidth=3.0, label=f"reference: {ref[-1]:.4f}", zorder=5)
    ax.set_yscale("log")
    ax.set_ylim(0.02, 1000)
    ax.set_yticks([0.03, 0.1, 1, 10, 100, 1000])
    ax.set_yticklabels(["0.03", "0.1", "1", "10", "100", "1000"])
    ax.minorticks_off()
    ax.set_xlim(0, 60)
    ax.set_xlabel("epoch")
    ax.set_ylabel("mean log loss (log scale)")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.2), frameon=False, fontsize=11, ncol=2)
    style.save(fig, OUT / "loss-curves.svg", "Training loss of the reference optimiser and of six variants with one mistake each",
               "Seven loss curves against epoch on a log axis. Final loss: reference " + f"{ref[-1]:.4f}, " + ", ".join(f"{l} {rows[n][0]:.3g}" for n, l in zip(runs["switches"], SHORT)) + ".")


def check_grid(runs, rows):
    nchk = len(runs["checks"])
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "Which checks catch which mistake", "Each row is one mistake put back alone; a red cell is a failed check")
    ax = fig.add_axes([0.29, 0.1, 0.67, 0.64])
    ax.set_xlim(0, nchk)
    ax.set_ylim(0, len(SHORT))
    for i, name in enumerate(runs["switches"]):
        f = single(runs, name)["fails"]
        listed = rows[name][2]
        want = {int(k) for k in re.findall(r"\d+", listed)} if listed != "none" else set()
        got = {k + 1 for k in range(nchk) if f >> k & 1}
        assert want == got, (name, want, got)
        y = len(SHORT) - 1 - i
        for k in range(nchk):
            bad = f >> k & 1
            ax.add_patch(Rectangle((k + 0.06, y + 0.08), 0.88, 0.84, facecolor=RED if bad else "#dfe9df", edgecolor="none", zorder=2))
            ax.text(k + 0.5, y + 0.5, "x" if bad else "", ha="center", va="center", color="white", fontsize=13, fontweight="bold", zorder=3)
    ax.set_yticks([len(SHORT) - 1 - i + 0.5 for i in range(len(SHORT))])
    ax.set_yticklabels(SHORT, fontsize=12)
    ax.set_xticks([k + 0.5 for k in range(nchk)])
    ax.set_xticklabels([str(k + 1) for k in range(nchk)], fontsize=12)
    ax.xaxis.tick_top()
    ax.tick_params(length=0)
    for s in ("left", "bottom", "top"):
        ax.spines[s].set_visible(False)
    fig.text(0.04, 0.045, "Checks: 1 gradient, 2 first step downhill, 3 first Adam step is lr, 4 no blow-up,", fontsize=11, color=MUTED)
    fig.text(0.04, 0.012, "5 final loss, 6 held-out accuracy, 7 batches hold both classes.", fontsize=11, color=MUTED)
    style.save(fig, OUT / "checks-by-mistake.svg", "Checks failed by each single mistake",
               "A grid of six mistakes by seven checks. " + "; ".join(f"{l}: fails checks {rows[n][2]}" for n, l in zip(runs["switches"], SHORT)) + ".")


def accuracy_vs_checks(runs, ref_acc):
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "Accuracy alone misses some broken runs", "All 64 combinations of the six mistakes: held-out accuracy against checks failed")
    ax = fig.add_axes([0.11, 0.27, 0.84, 0.52])
    xs, ys = [], []
    for r in runs["runs"].values():
        xs.append(bin(r["fails"]).count("1"))
        ys.append(r["acc"])
    xs, ys = np.array(xs), np.array(ys)
    rng = np.random.default_rng(0)
    ax.axhspan(ref_acc - 0.02, 1.0, color="#dfe9df", zorder=0)
    ax.scatter(xs + rng.uniform(-0.18, 0.18, len(xs)), ys, s=34, color=BLUE, alpha=0.8, zorder=3, linewidths=0)
    ax.set_xlim(-0.6, 7.6)
    ax.set_ylim(0, 1.02)
    ax.set_xlabel("checks failed (of 7)")
    ax.set_ylabel("held-out accuracy")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    broken = xs > 0
    ok = int(np.sum(broken & (ys >= ref_acc - 0.02)))
    ax.text(7.5, 0.5, "green band: within 2 points\nof the reference", ha="right", va="center", fontsize=12, color="#2f5e3b")
    fig.text(0.04, 0.09, f"{ok} of the {int(broken.sum())} combinations that fail a check still score within 2 points", fontsize=12, color=MUTED)
    fig.text(0.04, 0.04, f"of the reference's {ref_acc:.4f}: the checks see what a test-set number does not show.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "accuracy-vs-checks.svg", "Held-out accuracy of all 64 mistake combinations against the number of checks failed",
               f"A scatter of 64 runs. {ok} of the {int(broken.sum())} runs that fail at least one check have a held-out accuracy within 2 points of the reference {ref_acc:.4f}.")
    return ok, int(broken.sum())


def lab(runs):
    step = 5
    lines = ["// Generated by scripts/figures/ml/m02_09_capstone.py from the lesson's harness run (every subset of six mistakes, seven checks). Nothing here runs an optimiser.",
             f"export const SWITCHES = {json.dumps(runs['switches'])};",
             f"export const CHECKS = {json.dumps(runs['checks'], indent=2)};",
             f"export const REF = {{ loss: {runs['ref_loss']:.5g}, acc: {runs['ref_acc']:.4f} }};",
             "// MEASURED[mask]: [failed-check bit set, held-out accuracy, training-loss curve every 5 epochs (epoch 0 to 60), first-step size over lr in the worst weight, gradient-check error]",
             "export const MEASURED = ["]
    for m in range(2 ** len(runs["switches"])):
        r = runs["runs"][str(m)]
        cv = [float(f"{min(c, 1e4):.3g}") for c in r["curve"][::step]]
        lines.append(f"  [{r['fails']}, {r['acc']:.4f}, {json.dumps(cv)}, {float(f'{r['first_move']:.3g}')}, {float(f'{min(r['gcheck'], 1e3):.3g}')}],")
    lines.append("];")
    LAB.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    text = Path(sys.argv[1]).read_text(encoding="utf-8")
    runs = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
    ref_loss, ref_acc, rows = parse(text, runs)
    curves(runs, ref_loss, rows)
    check_grid(runs, rows)
    print(accuracy_vs_checks(runs, ref_acc))
    lab(runs)
