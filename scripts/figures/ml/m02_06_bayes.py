"""Figures of content/ml/02-math-for-machine-learning/06-probability-distributions-and-bayes-theorem.

Needs numpy and matplotlib. The numbers on the pictures are read from the captured output of the lesson's programs, so picture and text are the same run:

    python scripts/figures/ml/m02_06_bayes.py p1_ladder.out.txt w2_screening.out.txt
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from style import AMBER, INK, MUTED, RED

OUT = style.ROOT / "content/ml/02-math-for-machine-learning/06-probability-distributions-and-bayes-theorem/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"


def need(text, pattern):
    m = re.search(pattern, text)
    if not m:
        raise SystemExit(f"not found in the captured output: {pattern}")
    return m.groups()


def curve(p1, w2):
    t1 = Path(p1).read_text(encoding="utf-8")
    t2 = Path(w2).read_text(encoding="utf-8")
    sens, spec = (float(v) for v in need(t1, r"sensitivity P\(positive \| malignant\) = \d+/\d+ = ([\d.]+)\nspecificity P\(negative \| benign\)\s+= \d+/\d+ = ([\d.]+)"))
    rows = re.findall(r"^\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)$", t2.split("best case")[1].split("base rate 0.001, 20,000")[0], flags=re.M)
    assert len(rows) == 4
    b = np.array([[float(v) for v in r] for r in rows])
    s_lo, s_hi, c_lo, c_hi = (float(v) for v in need(t2, r"sensitivity [\d.]+ \(95% interval ([\d.]+) to ([\d.]+)\); specificity [\d.]+ \(95% interval ([\d.]+) to ([\d.]+)\)"))
    xs = np.logspace(-3, np.log10(0.5), 200)
    ppv = lambda x, se, sp: se * x / (se * x + (1 - sp) * (1 - x))
    fig = style.new_figure(7.4, 5.2)
    style.heading(fig, "A positive result depends on the base rate", "Test A, Wisconsin breast-cancer data, with 95% intervals")
    ax = fig.add_axes([0.12, 0.3, 0.83, 0.48])
    ax.fill_between(xs, ppv(xs, s_lo, c_lo), ppv(xs, s_hi, c_hi), color=AMBER, alpha=0.3, linewidth=0, label="95% intervals of sensitivity and specificity")
    ax.plot(xs, ppv(xs, sens, spec), color=RED, linewidth=2.4, label=f"sensitivity {sens:.3f}, specificity {spec:.3f}")
    for base, post, lo, hi in b:
        ax.scatter([base], [post], color=RED, s=36, zorder=5)
        ax.annotate(f"{post:.3f}", (base, post), textcoords="offset points", xytext=((-8, 8) if base > 0.2 else ((10, 8) if base < 0.002 else (6, -16))), ha=("right" if base > 0.2 else "left"), fontsize=12)
    ax.set_xscale("log")
    ax.set_xticks([0.001, 0.01, 0.1, 0.5])
    ax.set_xticklabels(["0.1%", "1%", "10%", "50%"])
    ax.set_ylim(0, 1.05)
    ax.set_xlabel("share of the people tested who are sick (base rate)")
    ax.set_ylabel("P(sick | positive)")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper left", frameon=False, fontsize=12)
    fig.text(0.04, 0.12, "Dots: base rates 37.3% (the data), 5%, 1% and 0.1%. The test never changes;", fontsize=12, color=MUTED)
    fig.text(0.04, 0.07, "at 0.1% a positive result still leaves about one chance in a hundred.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "posterior-by-base-rate.svg", "Posterior probability of disease after a positive test, against the base rate",
               f"A curve of P(sick given positive) against the base rate on a logarithmic axis from 0.1% to 50%, for a test with sensitivity {sens:.3f} and specificity {spec:.3f}, with a band for the 95% intervals ({s_lo:.3f} to {s_hi:.3f} and {c_lo:.3f} to {c_hi:.3f}). The posterior is "
               + ", ".join(f"{p:.3f} at {x:.1%}" for x, p, _, _ in reversed(b)) + ".")


def alerts(p1):
    t = Path(p1).read_text(encoding="utf-8")
    rows = re.findall(r"^\s*([\d.]+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+([\d.]+)$", t.split("100,000 people at each base rate, counted out")[1], flags=re.M)
    assert len(rows) == 4
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "Alerts per 100,000 people tested", "Same test, four base rates; red = cases caught, grey = false alarms")
    ax = fig.add_axes([0.2, 0.27, 0.75, 0.5])
    ys = np.arange(len(rows))[::-1]
    for y, (rate, sick, caught, benign, fa, post) in zip(ys, rows):
        caught, fa = int(caught), int(fa)
        ax.barh(y, fa, color=GREY, height=0.6, zorder=3)
        ax.barh(y, caught, left=fa, color=RED, height=0.6, zorder=3)
        ax.text(fa + caught + 400, y, f"{caught:,} caught, {fa:,} false", va="center", fontsize=12)
    ax.set_yticks(ys)
    ax.set_yticklabels([f"{float(r[0]):.1%}" for r in rows])
    ax.set_xlim(0, 75000)
    ax.set_xticks([0, 20000, 40000])
    ax.set_xticklabels(["0", "20,000", "40,000"])
    ax.set_xlabel("alerts")
    ax.set_ylabel("base rate")
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    fig.text(0.04, 0.11, "False alarms hardly change (5,269 to 8,395): they come from the healthy majority.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.06, "Caught cases fall in step with the number of sick people.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "alerts-by-base-rate.svg", "Alerts from one test at four base rates, split into caught cases and false alarms",
               "Four horizontal bars for base rates of 37.3%, 5%, 1% and 0.1% among 100,000 people: " + "; ".join(f"{float(r[0]):.1%}: {int(r[2]):,} caught and {int(r[4]):,} false alarms, posterior {float(r[5]):.3f}" for r in rows) + ".")


def naive(p1):
    t = Path(p1).read_text(encoding="utf-8")
    parts = re.findall(r"A and (\w) \(([^)]*)\) both positive.*?multiplying the two ratios says ([\d.]+); counting the (\d+) tumours where both were positive says ([\d.]+)", t, flags=re.S)
    assert len(parts) == 2
    fig = style.new_figure(7.4, 4.6)
    style.heading(fig, "Product of ratios against counting", "Two positive tests on the same 569 tumours")
    ax = fig.add_axes([0.1, 0.27, 0.86, 0.5])
    w = 0.34
    for i, (letter, what, nv, n, real) in enumerate(parts):
        ax.bar(i - w / 2, float(nv), w, color=GREY, zorder=3)
        ax.bar(i + w / 2, float(real), w, color=RED, zorder=3)
        ax.text(i - w / 2, float(nv) + 0.01, f"{float(nv):.3f}", ha="center", fontsize=12)
        ax.text(i + w / 2, float(real) + 0.01, f"{float(real):.3f}", ha="center", fontsize=12)
    ax.set_xticks(range(2))
    ax.set_xticklabels([f"A + {what}\n({n} both positive)" for _, what, _, n, _ in parts])
    ax.set_ylim(0.85, 1.01)
    ax.set_ylabel("P(malignant | both)")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    from matplotlib.patches import Patch
    ax.legend(handles=[Patch(color=GREY, label="product of likelihood ratios"), Patch(color=RED, label="counted in the data")], loc="upper left", frameon=False, fontsize=12, ncol=2, bbox_to_anchor=(0, 1.2))
    ax.text(0.0, -0.3, "", transform=ax.transAxes)
    fig.text(0.04, 0.1, "The product is too high for radius, which repeats what concave points already said,", fontsize=12, color=MUTED)
    fig.text(0.04, 0.05, "and too low for texture. The axis starts at 0.85.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "naive-vs-counted.svg", "Posterior from multiplying likelihood ratios against the posterior counted in the data",
               "Two pairs of bars. For test A with worst radius the product of likelihood ratios gives " + f"{float(parts[0][2]):.3f}" + " and counting " + f"{parts[0][3]} tumours gives {float(parts[0][4]):.3f}" + ". For test A with mean texture the product gives " + f"{float(parts[1][2]):.3f}" + " and counting " + f"{parts[1][3]} tumours gives {float(parts[1][4]):.3f}" + ". The axis starts at 0.85.")


if __name__ == "__main__":
    p1, w2 = sys.argv[1], sys.argv[2]
    curve(p1, w2)
    alerts(p1)
    naive(p1)
