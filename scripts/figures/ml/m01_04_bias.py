"""Figures of content/ml/01-ml-foundations-and-evaluation/04-bias-variance-tradeoff-underfitting-overfitting.

Needs numpy, matplotlib and scikit-learn. The numbers written on the pictures are read from the captured output of the lesson's programs, so the picture and the text are the same run:

    python scripts/figures/ml/m01_04_bias.py p1_ladder.out.txt w4_degree_n.out.txt w5_knn.out.txt [hand ladder degree knn]
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from sklearn.datasets import load_diabetes
from style import AMBER, INK, MUTED, RED

OUT = style.ROOT / "content/ml/01-ml-foundations-and-evaluation/04-bias-variance-tradeoff-underfitting-overfitting/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"
GREEN = "#3b7d4f"


def table(text, pattern, cols):
    rows = re.findall(pattern, text, flags=re.M)
    assert rows, pattern
    return np.array([[float(v) for v in r] for r in rows]).reshape(len(rows), cols)


def hand(p1):
    text = Path(p1).read_text(encoding="utf-8")
    res = {int(d): (float(a), float(b)) for d, a, b in re.findall(r"degree (\d): training error\s+([\d.]+), predicts .*?error ([\d.]+)", text)}
    X, y = load_diabetes(return_X_y=True, scaled=False)
    bmi, prog = X[:, 2], y
    learn, held = [0, 1, 2, 3], [4, 5]
    z = lambda b: (b - 30) / 12
    fig = style.new_figure(7.4, 4.5)
    style.heading(fig, "Four patients to learn from, two to predict", "Real patients; body-mass index against disease progression")
    grid = np.linspace(20, 34, 100)
    for k, d in enumerate((0, 1, 3)):
        ax = fig.add_axes([0.1 + k * 0.31, 0.27, 0.26, 0.5])
        coef = np.polynomial.polynomial.polyfit(z(bmi[learn]), prog[learn], d)
        ax.plot(grid, np.polynomial.polynomial.polyval(z(grid), coef), color=RED, linewidth=2)
        ax.scatter(bmi[learn], prog[learn], s=46, color=BLUE, zorder=4)
        ax.scatter(bmi[held], prog[held], s=46, color=AMBER, edgecolor=INK, linewidth=0.8, zorder=5)
        ax.set_ylim(40, 260)
        ax.set_xlim(20, 34)
        ax.set_xticks([22, 28, 34])
        ax.set_yticks([50, 150, 250])
        if k:
            ax.set_yticklabels([])
        ax.set_title(f"degree {d}", loc="left", fontsize=12, fontweight="bold")
        ax.text(0.97, 0.05, f"train {res[d][0]:.1f}\nheld out {res[d][1]:.1f}", transform=ax.transAxes, fontsize=12, color=INK, va="bottom", ha="right")
        ax.grid(True, axis="y")
        ax.set_axisbelow(True)
    fig.text(0.04, 0.115, "Blue: the four patients the curve is fitted to. Amber: the two held out.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "Errors are root-mean-square, in progression units. The degree 3 curve", fontsize=12, color=MUTED)
    fig.text(0.04, 0.02, "passes through all four, so its training error is 0.0.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "four-patients-three-degrees.svg", "Three polynomials fitted to four diabetes patients",
               f"Three panels, each with four patients the curve is fitted to and two held out. Degree 0 (a flat line) has training error {res[0][0]:.1f} and held-out error {res[0][1]:.1f}; degree 1 (a straight line) {res[1][0]:.1f} and {res[1][1]:.1f}; degree 3, which passes through all four patients, {res[3][0]:.1f} and {res[3][1]:.1f}.")


def ladder(p1):
    text = Path(p1).read_text(encoding="utf-8")
    t = table(text, r"^\s+(\d)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)$", 5)
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "The error of a polynomial fitted to 20 patients", "200 samples of 20; errors in progression units; the vertical axis is logarithmic")
    ax = fig.add_axes([0.12, 0.27, 0.82, 0.5])
    for col, colour, label, marker in ((1, BLUE, "train error", "o"), (2, RED, "test error", "s"), (3, AMBER, "spread of the fits", "^")):
        ax.plot(t[:, 0], t[:, col], color=colour, marker=marker, linewidth=2, markersize=7, label=label)
    ax.set_yscale("log")
    ax.set_xticks(range(7))
    ax.set_xlabel("degree of the polynomial")
    ax.set_ylim(10, 30000)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper left", frameon=False, fontsize=12)
    ax.annotate(f"{t[1, 2]:.1f}", (1, t[1, 2]), textcoords="offset points", xytext=(0, 9), ha="center", fontsize=12, color=RED)
    ax.annotate(f"{t[6, 2]:,.0f}", (6, t[6, 2]), textcoords="offset points", xytext=(-12, 2), ha="right", fontsize=12, color=RED)
    fig.text(0.04, 0.115, "Training error only falls. Test error is lowest at degree 1 and the spread of the", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "fits, how far the curve moves between samples, takes over from degree 3.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "degree-train-test-spread.svg", "Train error, test error and spread of the fits against polynomial degree",
               f"Lines for degrees 0 to 6 on 20-patient samples. Train error falls from {t[0, 1]:.1f} to {t[6, 1]:.1f}. Test error is {t[0, 2]:.1f} at degree 0, lowest at degree 1 ({t[1, 2]:.1f}), then {t[3, 2]:.1f} at degree 3 and {t[6, 2]:,.0f} at degree 6. The spread of the fits grows from {t[0, 3]:.1f} to {t[6, 3]:,.0f}. The vertical axis is logarithmic.")


def degree(p4):
    text = Path(p4).read_text(encoding="utf-8")
    t = table(text, r"^\s+(\d)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)$", 7)
    fig = style.new_figure(7.4, 4.9)
    style.heading(fig, "What extra degrees cost at three sample sizes", "Cross-validated error, median of 30 samples; logarithmic axis")
    ax = fig.add_axes([0.12, 0.27, 0.82, 0.5])
    for col, colour, n in ((2, RED, 20), (4, AMBER, 60), (6, BLUE, 442)):
        ax.plot(t[:, 0], t[:, col], color=colour, marker="o", linewidth=2, markersize=6, label=f"{n} patients")
    ax.set_yscale("log")
    ax.set_ylim(50, 12000)
    ax.set_xticks(range(9))
    ax.set_xlabel("degree of the polynomial")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper left", frameon=False, fontsize=12)
    ax.annotate(f"{t[6, 2]:,.0f}", (6, t[6, 2]), textcoords="offset points", xytext=(-5, 8), ha="right", fontsize=12, color=RED)
    ax.annotate(f"{t[6, 6]:.1f}", (6, t[6, 6]), textcoords="offset points", xytext=(0, 8), ha="center", fontsize=12, color=BLUE)
    fig.text(0.04, 0.115, "The best degree is 1 at every size. What changes is the price of going past it:", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, f"degree 6 costs {t[6, 2]:,.0f} at 20 patients, {t[6, 4]:.1f} at 60 and {t[6, 6]:.1f} at 442.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "degree-cost-by-sample-size.svg", "Cross-validated error against polynomial degree for 20, 60 and 442 patients",
               f"Three lines over degrees 0 to 8. With 20 patients the error is {t[1, 2]:.1f} at degree 1 and {t[6, 2]:,.0f} at degree 6; with 60 patients {t[1, 4]:.1f} and {t[6, 4]:.1f}; with all 442, {t[1, 6]:.1f} and {t[6, 6]:.1f}. The vertical axis is logarithmic.")


def knn(p5):
    text = Path(p5).read_text(encoding="utf-8")
    t = table(text, r"^\s*(\d+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)$", 5)
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "Nearest-neighbour regression: the knob is k", "200 samples of 100 patients; each patient predicted by fits that never saw it")
    ax = fig.add_axes([0.12, 0.27, 0.82, 0.5])
    xs = np.arange(len(t))
    for col, colour, label, marker in ((1, BLUE, "train error", "o"), (2, RED, "test error", "s"), (3, AMBER, "spread of the fits", "^"), (4, GREEN, "bias and noise", "d")):
        ax.plot(xs, t[:, col], color=colour, marker=marker, linewidth=2, markersize=7, label=label)
    ax.set_xticks(xs)
    ax.set_xticklabels([f"{int(k)}" for k in t[:, 0]])
    ax.set_xlabel("k, the number of neighbours averaged (more rigid to the right)")
    ax.set_ylim(0, 100)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", frameon=False, fontsize=12, ncol=2)
    best = int(np.argmin(t[:, 2]))
    ax.annotate(f"best: k = {int(t[best, 0])}, {t[best, 2]:.1f}", (best, t[best, 2]), textcoords="offset points", xytext=(0, -36), ha="center", fontsize=12, color=RED)
    fig.text(0.04, 0.115, "Small k: the spread is large. Large k: the average fit is far from the patients.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "The test error is lowest in between.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "knn-spread-and-bias.svg", "Train error, test error, spread and bias of k-nearest-neighbour regression",
               f"Lines for k = {', '.join(str(int(k)) for k in t[:, 0])} on 100-patient samples. The spread of the fits falls from {t[0, 3]:.1f} to {t[-1, 3]:.1f}; the bias-and-noise part is {t[0, 4]:.1f} at k = 1 and {t[-1, 4]:.1f} at k = 100; the test error is lowest at k = {int(t[best, 0])} ({t[best, 2]:.1f}).")


if __name__ == "__main__":
    p1, p4, p5 = sys.argv[1:4]
    which = set(sys.argv[4:]) or {"hand", "ladder", "degree", "knn"}
    if "hand" in which:
        hand(p1)
    if "ladder" in which:
        ladder(p1)
    if "degree" in which:
        degree(p4)
    if "knn" in which:
        knn(p5)
