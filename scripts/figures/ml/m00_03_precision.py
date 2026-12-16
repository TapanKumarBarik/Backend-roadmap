"""Figures of content/ml/00-python-data-stack-and-eda/03-numpy-linear-algebra-random-and-aggregations.

Needs numpy and matplotlib. Nothing is measured again here: every number is read from the captured output of the lesson's workflows (the folder that holds
p2_sum_error.out.txt, p3_diabetes_solve.out.txt and p4_hilbert.out.txt is the first argument), so the pictures and the tables in the text are the same runs.

    python scripts/figures/ml/m00_03_precision.py path/to/folder [sums hilbert diabetes]
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import style
from style import AMBER, AMBER_TEXT, INK, MUTED, RED, SUBTLE

OUT = style.ROOT / "content/ml/00-python-data-stack-and-eda/03-numpy-linear-algebra-random-and-aggregations/images"
style.setup()
TEAL = "#1d7f72"
BLUE = "#2b5f8a"
FLOAT = r"([\d.]+e[+-]?\d+)"


def sums(folder):
    rows = []
    for line in (folder / "p2_sum_error.out.txt").read_text(encoding="utf-8").splitlines():
        m = re.match(rf"\s*([\d,]+)\s+{FLOAT}\s+{FLOAT}\s+{FLOAT}\s+([\d.]+e[+-]?\d+)", line)
        if m:
            rows.append([int(m[1].replace(",", ""))] + [float(m[k]) for k in (2, 3, 4)])
    n = [r[0] for r in rows]
    fig = style.new_figure(7.4, 4.7)
    style.heading(fig, "Adding a million copies of 0.1 in float32", "Relative error against the exact sum of the numbers stored, by number of additions")
    ax = fig.add_axes([0.15, 0.17, 0.80, 0.63])
    series = [("one at a time", 1, RED), ("NumPy's pairwise sum", 2, AMBER), ("Kahan", 3, TEAL)]
    for name, k, colour in series:
        ax.plot(n, [r[k] for r in rows], color=colour, marker="o", markersize=7, linewidth=2.4, zorder=4)
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_xticks(n)
    ax.set_xticklabels([f"{v:,}" for v in n])
    ax.minorticks_off()
    ax.set_ylim(2e-9, 3e-2)
    ax.set_xlabel("n additions")
    ax.set_ylabel("relative error")
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.text(n[-1], rows[-1][1] * 1.5, "one at a time", color=RED, fontsize=12, ha="right", va="bottom")
    ax.text(n[0] * 1.1, rows[0][2] * 1.6, "NumPy's pairwise sum", color=AMBER_TEXT, fontsize=12, va="bottom")
    ax.text(n[0] * 1.1, rows[0][3] * 0.62, "Kahan: as good as float32 can say the answer", color=TEAL, fontsize=12, va="top")
    style.save(fig, OUT / "sum-error-by-method.svg", "Error of three ways to add one million float32 numbers",
               "On log scales, the relative error of a sum of n copies of float32 0.1 for n from 1,000 to 1,000,000. Adding one at a time grows from about 1e-5 to about 1e-2. "
               "NumPy's pairwise sum stays near 1e-7. Kahan's compensated sum stays at 1.5e-8, the rounding of the final answer to float32.")


def hilbert(folder):
    rows = []
    for line in (folder / "p4_hilbert.out.txt").read_text(encoding="utf-8").splitlines():
        m = re.match(rf"\s*(\d+)\s+{FLOAT}\s+([\d.]+)\s+([\d.]+)", line)
        if m:
            rows.append((int(m[1]), float(m[2]), float(m[4])))
    k = np.log10([r[1] for r in rows])
    digits = [r[2] for r in rows]
    fig = style.new_figure(7.4, 4.7)
    style.heading(fig, "A condition number is a bound, and it runs out at 10^16", "Hilbert matrices n = 2 to 13, solve(H, H @ ones) in float64")
    ax = fig.add_axes([0.12, 0.17, 0.83, 0.63])
    xs = np.linspace(0, 18, 50)
    ax.fill_between(xs, 0, np.clip(16 - xs, 0, 16), color="#f6d9b0", zorder=2)
    ax.plot(xs, np.clip(16 - xs, 0, 16), color=AMBER_TEXT, linewidth=1.8, linestyle=(0, (4, 3)), zorder=3)
    ax.plot(k, digits, color=BLUE, marker="o", markersize=7, linewidth=2.4, zorder=5)
    ax.set_xlim(0, 18.5)
    ax.set_ylim(0, 16.5)
    ax.set_xlabel("log10 of the condition number")
    ax.set_ylabel("correct digits in the answer")
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.text(0.8, 2.2, "16 - log10(kappa): the usual\nrule of thumb for digits left", color=AMBER_TEXT, fontsize=12, va="bottom")
    ax.text(18.2, 4.8, "n = 12 and 13:\nno digits left", color=BLUE, fontsize=12, ha="right", va="bottom", fontweight="bold")
    style.save(fig, OUT / "hilbert-digits-left.svg", "Correct digits against condition number for Hilbert matrices",
               "For Hilbert matrices of size 2 to 13, the number of correct digits in the solution of a linear system in float64 falls from about 15 to 0 as the condition number "
               "grows from 19 to 1.5 times 10 to the 18. The rule of thumb 16 minus log10 of the condition number sits at or below the measured digits throughout, and by n = 12 "
               "the condition number is 1.8 times 10 to the 16 and 0.2 digits remain.")


def diabetes(folder):
    text = (folder / "p3_diabetes_solve.out.txt").read_text(encoding="utf-8")
    kappa_raw = float(re.search(rf"A\.T A: shape \(\d+, \d+\) \| condition number {FLOAT}", text)[1])
    kappa_std = float(re.search(rf"standardising the columns, condition number {FLOAT}", text)[1])
    kappa_a = float(re.search(rf"condition number of A itself: {FLOAT}", text)[1])
    errs = {name: float(re.search(rf"{pat}\s+{FLOAT}", text)[1]) for name, pat in [("inv(A.T A) @ (A.T y)", r"inv\(A\.T A\) @ \(A\.T y\)"), ("solve(A.T A, A.T y)", r"solve\(A\.T A, A\.T y\)"), ("QR of A", r"QR of A")]}
    fig = style.new_figure(7.4, 4.4)
    style.heading(fig, "Real data, real conditioning: 442 patients", "Left, condition numbers. Right, error of three solvers against lstsq")
    ax = fig.add_axes([0.17, 0.17, 0.29, 0.63])
    labels = ["A.T A, raw", "A.T A, scaled", "A itself, raw"]
    vals = [kappa_raw, kappa_std, kappa_a]
    ax.barh(range(3), np.log10(vals), color=[RED, TEAL, AMBER], height=0.62, zorder=3)
    for i, v in enumerate(vals):
        ax.text(np.log10(v) + 0.15, i, f"{v:.1e}", va="center", fontsize=11.5, color=INK)
    ax.set_yticks(range(3))
    ax.set_yticklabels(labels, fontsize=11.5)
    ax.invert_yaxis()
    ax.set_xlim(0, 11.5)
    ax.set_xticks([0, 4, 8])
    ax.set_xticklabels(["1", "1e4", "1e8"])
    ax.set_xlabel("condition number")
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    ax.spines["left"].set_visible(False)
    ax.tick_params(axis="y", length=0)
    ax2 = fig.add_axes([0.72, 0.17, 0.25, 0.63])
    names = list(errs)
    ax2.barh(range(3), [-np.log10(errs[n]) for n in names], color=[RED, AMBER, TEAL], height=0.62, zorder=3)
    for i, n in enumerate(names):
        ax2.text(-np.log10(errs[n]) + 0.2, i, f"{errs[n]:.1e}", va="center", fontsize=11.5, color=INK)
    ax2.set_yticks(range(3))
    ax2.set_yticklabels([f"{n}" for n in names], fontsize=11)
    ax2.yaxis.set_label_position("left")
    ax2.invert_yaxis()
    ax2.set_xlim(0, 19)
    ax2.set_xlabel("digits that agree")
    ax2.grid(True, axis="x")
    ax2.set_axisbelow(True)
    ax2.spines["left"].set_visible(False)
    ax2.tick_params(axis="y", length=0)
    style.save(fig, OUT / "diabetes-conditioning.svg", "Condition numbers and solver accuracy on the diabetes data",
               f"Left, the condition number of the normal-equations matrix for the diabetes data in its own units, {kappa_raw:.1e}, and after standardising the columns, {kappa_std:.0f}; "
               f"the condition number of the design matrix itself is {kappa_a:.1e}, the square root of the first. Right, how many digits three solvers agree with lstsq: inverting about 11, "
               "solving the normal equations about 12, and a QR factorisation about 13.")


if __name__ == "__main__":
    args = sys.argv[1:]
    folder = Path(args[0])
    which = args[1:] or ["sums", "hilbert", "diabetes"]
    if "sums" in which:
        sums(folder)
    if "hilbert" in which:
        hilbert(folder)
    if "diabetes" in which:
        diabetes(folder)
