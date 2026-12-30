"""Figures of content/ml/02-math-for-machine-learning/04-floating-point-and-numerical-stability.

Needs numpy and matplotlib. The numbers drawn are recomputed here from the same formulas as the lesson's programs and checked against their captured outputs (pass the path
of variance_stability.out.txt as the first argument and finite_difference_step.out.txt as the second), so the pictures and the text are the same run.

    python scripts/figures/ml/m02_04_floating_point.py variance_stability.out.txt finite_difference_step.out.txt
"""
import math
import random
import statistics
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from style import AMBER_TEXT, INK, MUTED, RED, SUBTLE

OUT = style.ROOT / "content/ml/02-math-for-machine-learning/04-floating-point-and-numerical-stability/images"
style.setup()
import matplotlib.pyplot as plt

BLUE = "#2b5f8a"
EPS = float(np.finfo(np.float64).eps)


def loglog_axes(fig, rect, xlabel, ylabel):
    ax = fig.add_axes(rect)
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_xlabel(xlabel)
    ax.set_ylabel(ylabel)
    ax.grid(True, which="major")
    ax.set_axisbelow(True)
    return ax


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_spacing():
    """The gap to the next float grows in step with the number: once the gap passes 1, adding 1 changes nothing."""
    fig = style.new_figure(7.0, 6.4)
    style.heading(fig, "The gap between neighbouring floats", "Each format keeps a fixed number of digits, so the gap grows with the number.")
    ax = loglog_axes(fig, [0.14, 0.10, 0.80, 0.72], "the number x", "gap to the next float of the same format")
    xs = np.logspace(0, 18, 600)
    for dt, color, label in ((np.float16, RED, "float16"), (np.float32, AMBER_TEXT, "float32"), (np.float64, BLUE, "float64")):
        top = float(np.finfo(dt).max)
        sel = xs[xs < top]
        gap = np.array([float(np.spacing(dt(v))) for v in sel])
        ax.plot(sel, gap, color=color, linewidth=2.4, label=label)
    ax.axhline(1.0, color=SUBTLE, linewidth=1.3, linestyle=(0, (5, 4)))
    ax.text(4e7, 1e-11, "dashed: gap = 1, adding 1 does nothing", fontsize=12, color=MUTED)
    ax.plot([2 ** 24], [1.0], "o", color=AMBER_TEXT, markersize=7, zorder=5)
    ax.text(4e7, 1e-13, "float32 reaches it at 2^24 = 16,777,216", fontsize=12, color=AMBER_TEXT)
    ax.plot([2 ** 53], [1.0], "o", color=BLUE, markersize=7, zorder=5)
    ax.text(4e7, 1e-15, "float64 reaches it at 2^53, about 9e15", fontsize=12, color=BLUE)
    ax.set_xlim(1, 1e18)
    ax.set_ylim(1e-17, 1e13)
    ax.legend(loc="upper left", frameon=False, fontsize=12, bbox_to_anchor=(0.0, 0.93))
    style.save(fig, OUT / "gap-between-floats.svg", "The gap between a number and the next float of the same format, for float16, float32 and float64",
               "A log-log chart. The horizontal axis is a number x from 1 to 1e18 and the vertical axis is the gap to the next float. The three lines, for float16, float32 and float64, rise with x in steps. "
               "A dashed line marks a gap of 1: float32 reaches it at 2 to the 24, 16,777,216, and float64 at 2 to the 53, about 9e15. Above those numbers adding 1 changes nothing.")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_cancellation():
    """The relative error of ((1 + x) - 1) / x against x, with epsilon / x drawn through it."""
    ks = np.arange(1, 17)
    xs = 10.0 ** (-ks)
    err = np.array([max(abs(((1 + x) - 1) / x - 1), 1e-17) for x in xs])
    assert f"{err[11]:.1e}" == "8.9e-05" and err[15] == 1.0, (err[11], err[15])
    fig = style.new_figure(7.0, 6.0)
    style.heading(fig, "Subtracting nearly equal numbers", "((1 + x) - 1) / x should be exactly 1. The error grows like epsilon / x.")
    ax = loglog_axes(fig, [0.14, 0.11, 0.80, 0.72], "x", "relative error of the computed ratio")
    ax.plot(xs, err, "o-", color=RED, linewidth=2.0, markersize=6, label="measured")
    ax.plot(xs, EPS / xs, color=SUBTLE, linewidth=1.6, linestyle=(0, (5, 4)), label="epsilon / x")
    ax.set_xlim(1e-17, 1e0)
    ax.set_ylim(1e-16, 10)
    ax.invert_xaxis()
    ax.legend(loc="upper left", frameon=False, fontsize=12)
    style.save(fig, OUT / "cancellation-error-grows.svg", "Relative error of ((1 + x) - 1) / x against x, growing as epsilon over x",
               "A log-log chart with x decreasing to the right from 1 to 1e-16. Red dots show the measured relative error of ((1 + x) - 1) / x, which should be 1. The error is about 1e-13 at x = 1e-4, "
               "about 9e-5 at 1e-12, and about 1 at 1e-16. A dashed line shows epsilon divided by x, which the dots follow.")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_variance(captured):
    rng = random.Random(0)
    base = [rng.gauss(0.0, 1.0) for _ in range(10_000)]
    offsets = [1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9]
    naive_e, two_e = [], []
    for off in offsets:
        xs = [v + off for v in base]
        m = sum(xs) / len(xs)
        a = sum(v * v for v in xs) / len(xs) - m * m
        b = sum((v - m) ** 2 for v in xs) / len(xs)
        ref = float(statistics.pvariance(xs))
        naive_e.append(max(abs(a - ref) / ref, 1e-16))
        two_e.append(max(abs(b - ref) / ref, 1e-16))
    text = Path(captured).read_text(encoding="utf-8")
    assert f"{naive_e[4]:.1e}" in text, "the figure no longer matches variance_stability.out.txt"
    assert f"{naive_e[6]:.1e}" in text
    fig = style.new_figure(7.0, 6.0)
    style.heading(fig, "Two formulas for the same variance", "10,000 numbers with variance 1, shifted by an offset.")
    ax = loglog_axes(fig, [0.14, 0.11, 0.80, 0.72], "offset added to every number", "relative error of the variance")
    ax.plot(offsets, naive_e, "o-", color=RED, linewidth=2.2, markersize=6, label="mean(x^2) - mean(x)^2")
    ax.plot(offsets, two_e, "s-", color=BLUE, linewidth=2.2, markersize=6, label="mean of (x - mean)^2")
    ax.axhline(1.0, color=SUBTLE, linewidth=1.3, linestyle=(0, (5, 4)))
    ax.text(1.3e2, 1.6, "relative error 1: no correct digit", fontsize=12, color=MUTED)
    ax.set_ylim(1e-17, 1e4)
    ax.legend(loc="center right", frameon=False, fontsize=12, bbox_to_anchor=(1.0, 0.40))
    style.save(fig, OUT / "variance-naive-against-two-pass.svg", "Relative error of two variance formulas as the data move away from zero",
               "A log-log chart. The horizontal axis is the offset added to 10,000 numbers with variance 1, from 100 to 1e9. The red line, the shortcut mean of x squared minus the mean squared, "
               "rises from about 1e-12 to 1e-4 at an offset of a million and to an error of 1 at 1e8 and above. The blue line, the mean of squared distances from the mean, stays near 1e-16 throughout.")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_step(captured):
    hs = 10.0 ** (-np.arange(0, 17))
    truth = math.e
    err = np.array([abs((math.exp(1 + h) - math.exp(1 - h)) / (2 * h) - truth) for h in hs])
    text = Path(captured).read_text(encoding="utf-8")
    assert f"{err.min():.1e}" in text and "at h = 1e-05" in text, "the figure no longer matches finite_difference_step.out.txt"
    fig = style.new_figure(7.0, 6.0)
    style.heading(fig, "How small a step is too small", "Central difference of e^x at x = 1; the true slope is e.")
    ax = loglog_axes(fig, [0.14, 0.11, 0.80, 0.72], "step h", "absolute error of the slope")
    ax.plot(hs, np.maximum(err, 1e-13), "o-", color=BLUE, linewidth=2.2, markersize=6)
    k = 5
    assert abs(err[k] - err.min()) < 1e-12 and f"{err[k]:.1e}" == "5.9e-11"
    ax.plot([hs[k]], [err[k]], "o", color=RED, markersize=10, zorder=5)
    ax.annotate(f"best: h = 1e-5, error {err[k]:.0e}", xy=(hs[k], err[k]), xytext=(3e-4, 3e-12), fontsize=12, color=RED, arrowprops=dict(arrowstyle="-|>", color=RED, linewidth=1.3))
    ax.text(2e-2, 1e-10, "step too big:\nthe formula is\nnot exact", fontsize=12, color=MUTED, va="center", ha="center", linespacing=1.25)
    ax.text(3e-13, 1e-11, "step too small:\nthe subtraction\nloses the digits", fontsize=12, color=MUTED, va="center", ha="center", linespacing=1.25)
    ax.set_xlim(1e-17, 3)
    ax.invert_xaxis()
    ax.set_ylim(1e-13, 10)
    style.save(fig, OUT / "step-size-u-curve.svg", "Error of a central-difference slope against the step size, a U shape with its best at h = 1e-5",
               "A log-log chart with the step h decreasing to the right from 1 to 1e-16. The absolute error of the central-difference slope of e to the x at x = 1 falls from about 0.5 at h = 1 to a "
               "minimum near 6e-11 at h = 1e-5, then rises again to about 3 at h = 1e-16, where the computed slope is 0.")


if __name__ == "__main__":
    var_out = sys.argv[1] if len(sys.argv) > 1 else "variance_stability.out.txt"
    step_out = sys.argv[2] if len(sys.argv) > 2 else "finite_difference_step.out.txt"
    figure_spacing()
    figure_cancellation()
    figure_variance(var_out)
    figure_step(step_out)
