"""Figures of content/neural-networks/00-perceptrons-mlps-and-backpropagation/07-universal-approximation-and-deep-vs-wide-nets.

Needs numpy and matplotlib. Nothing here computes a number of its own: every figure runs one of the lesson's own programs (found by the first line of its
docstring in the README) or reads the captured output printed under it, so a figure and the lesson's "Observed output" can never disagree. Build the lesson first.

    python scripts/figures/nn/n00_07_approx.py
"""
import contextlib
import io
import math
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ml"))
import matplotlib.pyplot as plt
import style
from style import AMBER, AMBER_TEXT, INK, MUTED, PAPER, RED, SUBTLE

MODULE = style.ROOT / "content/neural-networks/00-perceptrons-mlps-and-backpropagation/07-universal-approximation-and-deep-vs-wide-nets"
OUT = MODULE / "images"
style.setup()
README = (MODULE / "README.md").read_text(encoding="utf-8")
MINUS = "\u2212"


def run_block(first_line):
    """Run the lesson's python block whose docstring starts with `first_line`; return its variables and what it printed."""
    match = re.search(r"```python\n(\"\"\"" + re.escape(first_line) + r".*?)```", README, flags=re.S)
    if not match:
        raise SystemExit(f"the program starting {first_line!r} is not in the lesson's README: build the lesson first")
    buffer = io.StringIO()
    namespace = {"__name__": "lesson"}
    with contextlib.redirect_stdout(buffer):
        exec(compile(match.group(1), "lesson-program", "exec"), namespace)
    return namespace, buffer.getvalue()


def captured(first_line):
    """The text printed under the numpy/torch block whose first line is `first_line` (those blocks have no Run button; their output is pasted)."""
    block = re.search(r"```python\n\"\"\"" + re.escape(first_line) + r".*?```\n+(?:[^\n]*\n)*?```text\n(.*?)```", README, flags=re.S)
    if not block:
        raise SystemExit(f"no captured output under the program starting {first_line!r}")
    return block.group(1)


def hand_built():
    ns, printed = run_block("A hand-built ReLU network")
    net, relu = ns["net"], ns["relu"]
    xs = np.linspace(0, 1, 201)
    fig = style.new_figure(7, 4.6)
    style.heading(fig, "Two ReLU units that pass through x squared at 0, 1/2 and 1", "network: 0.5 ReLU(x) + 1.0 ReLU(x " + MINUS + " 0.5)")
    ax = fig.add_axes([0.11, 0.14, 0.85, 0.68])
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.plot(xs, [0.5 * relu(x) for x in xs], color=SUBTLE, lw=2, ls="--", zorder=2)
    ax.plot(xs, [1.0 * relu(x - 0.5) for x in xs], color=AMBER, lw=2, ls="--", zorder=2)
    ax.plot(xs, xs ** 2, color=INK, lw=6, alpha=0.28, solid_capstyle="round", zorder=3)
    ax.plot(xs, [net(x) for x in xs], color=RED, lw=3, zorder=4)
    for x in (0.0, 0.5, 1.0):
        ax.plot([x], [net(x)], "o", color=PAPER, mec=RED, mew=2, markersize=9, zorder=5)
    ax.text(0.80, 0.47, "0.5 ReLU(x)", color=MUTED, fontsize=12, ha="center")
    ax.text(0.77, 0.10, "1.0 ReLU(x " + MINUS + " 0.5)", color=AMBER_TEXT, fontsize=12, ha="center")
    ax.text(0.16, 0.50, "sum (red)\nx squared (grey)", color=INK, fontsize=12, ha="left")
    ax.set_xlabel("x")
    ax.set_xlim(0, 1)
    ax.set_ylim(-0.05, 1.05)
    gaps = [net(x) - x * x for x in (0.25, 0.75)]
    style.save(fig, OUT / "hand-built-relu-net.svg", "A two-unit ReLU network through x squared",
               "Chart on [0, 1]. The curve x squared in grey, a red broken line made of 0.5 ReLU(x) plus 1.0 ReLU(x minus 0.5) that touches it at x = 0, 0.5 and 1, and the two weighted units as dashed lines. "
               f"The red line lies above the curve by {gaps[0]:.4f} at x = 0.25 and {gaps[1]:.4f} at x = 0.75.")


def sine_panels():
    ns, _ = run_block("Pass a ReLU network through a curve")
    f = ns["targets"]["sin(2*pi*x)"]
    build, evaluate, max_error = ns["build"], ns["evaluate"], ns["max_error"]
    fig = style.new_figure(7, 5.6)
    style.heading(fig, "Adding units: a sine wave through m + 1 points", "grey: the target, red: the network with m hidden ReLU units")
    xs = np.linspace(0, 1, 801)
    errs = []
    for i, m in enumerate((4, 8, 16, 32)):
        ax = fig.add_axes([0.08 + 0.48 * (i % 2), 0.50 - 0.40 * (i // 2) + 0.0, 0.40, 0.27])
        model = build(f, m)
        ax.plot(xs, [f(x) for x in xs], color=INK, lw=6, alpha=0.25, zorder=2)
        pts = list(model[0]) + [1.0]
        ax.plot(pts, [evaluate(model, x) if x < 1 else f(1.0) for x in pts], color=RED, lw=2.2, marker="o", markersize=3.5 if m <= 16 else 2, zorder=3)
        err = max_error(f, m)
        errs.append(err)
        ax.set_title(f"m = {m},  largest gap {err:.4f}", fontsize=12, color=INK, loc="left")
        ax.set_xlim(0, 1)
        ax.set_ylim(-1.25, 1.25)
        ax.set_xticks([0, 0.5, 1])
        ax.set_yticks([-1, 0, 1])
        ax.grid(True)
        ax.set_axisbelow(True)
    style.save(fig, OUT / "sine-through-m-units.svg", "A sine wave approximated by 4, 8, 16 and 32 ReLU units",
               "Four small charts of one sine period on [0, 1]. A broken line made by a one-hidden-layer ReLU network with m units follows the wave more closely as m grows: "
               f"the largest gap is {errs[0]:.3f} for m = 4, {errs[1]:.3f} for m = 8, {errs[2]:.4f} for m = 16 and {errs[3]:.4f} for m = 32.")


def error_curve():
    ns, _ = run_block("Pass a ReLU network through a curve")
    max_error = ns["max_error"]
    ms = [1, 2, 4, 8, 16, 32, 64]
    sq = [max_error(ns["targets"]["x*x"], m) for m in ms]
    sn = [max_error(ns["targets"]["sin(2*pi*x)"], m) for m in ms]
    rows = {}
    for line in captured("Train one-hidden-layer ReLU networks").splitlines():
        m = re.match(r"\s*(\d+)\s+([\d.]+)\s+\|\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+\|\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*$", line)
        if m:
            rows[int(m.group(1))] = [float(v) for v in m.groups()[1:]]
    tm = sorted(rows)
    fig = style.new_figure(7, 5.6)
    style.heading(fig, "Error against the number of units", "largest gap to the target, log scales")
    ax = fig.add_axes([0.13, 0.33, 0.83, 0.51])
    ax.grid(True)
    ax.set_axisbelow(True)
    h1, = ax.loglog(ms, sq, color=SUBTLE, lw=3, marker="s", markersize=6, zorder=3, label="x squared, built by hand: 1/(4 m\u00b2)")
    h2, = ax.loglog(ms[2:], sn[2:], color=INK, lw=3, marker="o", markersize=6, zorder=4, label="sine, built by hand: about 4.9 / m\u00b2")
    h3, = ax.loglog(tm, [rows[m][5] for m in tm], color=RED, lw=0, marker="v", markersize=9, zorder=5, label="sine, trained, bends spread (median of 5)")
    h4, = ax.loglog(tm, [rows[m][2] for m in tm], color=AMBER_TEXT, lw=0, marker="^", markersize=9, zorder=5, label="sine, trained, default start (median of 5)")
    fig.legend(handles=[h1, h2, h3, h4], loc="lower left", bbox_to_anchor=(0.05, 0.015), frameon=False, fontsize=12, ncol=1)
    ax.set_xlabel("hidden units m")
    ax.set_ylabel("largest gap")
    ax.set_xticks(ms)
    ax.set_xticklabels([str(m) for m in ms])
    style.save(fig, OUT / "error-against-units.svg", "Error of ReLU interpolants and of trained networks against the number of units",
               "Log-log chart of the largest gap to the target against the number of hidden ReLU units m from 1 to 64. The hand-built interpolants fall as 1 over m squared: "
               f"for x squared the gap is {sq[-1]:.1e} at m = 64, for the sine wave {sn[-1]:.1e}. Trained networks of the same size end well above that line, "
               f"for instance {rows[32][5]:.3f} against {sn[5]:.4f} at m = 32 when the kinks start spread over the interval, and more when they start from PyTorch defaults.")


def tent_figure():
    ns, printed = run_block("Fold the tent function")
    tent = ns["tent"]
    rows = [tuple(int(v) for v in m.groups()) for m in re.finditer(r"^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+True$", printed, flags=re.M)]
    ks = [r[0] for r in rows]
    deep = [r[1] for r in rows]
    shallow = [r[3] for r in rows]
    built = [r[4] for r in rows]
    fig = style.new_figure(7, 5.0)
    style.heading(fig, "Folding the tent: pieces from layers", "left: the tent composed k times, right: units needed")
    for i, k in enumerate((1, 2, 3, 4)):
        ax = fig.add_axes([0.07, 0.70 - 0.185 * i, 0.38, 0.12])
        n = 2 ** k
        ax.plot([j / n for j in range(n + 1)], [j % 2 for j in range(n + 1)], color=RED, lw=2.2, zorder=3)
        ax.set_xlim(0, 1)
        ax.set_ylim(-0.1, 1.1)
        ax.set_yticks([])
        ax.set_xticks([0, 1] if i == 3 else [])
        ax.text(1.02, 0.5, f"k = {k}\n{n} pieces", transform=ax.transAxes, fontsize=12, va="center", color=INK)
        for side in ("left",):
            ax.spines[side].set_visible(False)
    ax = fig.add_axes([0.66, 0.14, 0.30, 0.68])
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.semilogy(ks, shallow, color=INK, lw=3, marker="o", markersize=6, zorder=3)
    ax.semilogy(ks, deep, color=RED, lw=3, marker="s", markersize=6, zorder=4)
    ax.set_xlabel("k folds")
    ax.set_xticks(ks[::1])
    ax.text(8.3, 1.05, "one hidden layer:\nat least 2\u1d4f \u2212 1", color=INK, fontsize=12, ha="right", va="bottom")
    ax.text(1.0, 12, "stacked:\n2k", color=RED, fontsize=12, ha="left")
    style.save(fig, OUT / "tent-folds-and-units.svg", "The tent folded k times and the units that build it",
               f"Left, the tent function composed once to four times: zigzags with 2, 4, 8 and 16 straight pieces. Right, on a logarithmic axis, the units needed: stacked layers of two units use 2k, "
               f"{deep[-1]} for k = {ks[-1]}, while a single hidden layer needs at least 2 to the k minus 1, {shallow[-1]} for k = {ks[-1]}, and {built[-1]} are enough.")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    hand_built()
    sine_panels()
    error_curve()
    tent_figure()
