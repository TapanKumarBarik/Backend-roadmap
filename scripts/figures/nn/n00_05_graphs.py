"""Figures of content/neural-networks/00-perceptrons-mlps-and-backpropagation/05-computation-graphs-and-chain-rule-by-hand.

Needs numpy and matplotlib. Nothing here is random: a figure drawn twice is the same file.

    python scripts/figures/nn/n00_05_graphs.py

The numbers on the figures are computed here from the same formulas as the lesson's programs (a copy of the reverse-mode engine of section 1.4 sits
at the top), and the asserts fail if they drift from the values printed in the lesson.
"""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ml"))
import matplotlib.pyplot as plt
import style
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, RULE, SUBTLE, TINT

MODULE = style.ROOT / "content/neural-networks/00-perceptrons-mlps-and-backpropagation/05-computation-graphs-and-chain-rule-by-hand"
OUT = MODULE / "images"
style.setup()


# ---- the engine of section 1.4, in short -------------------------------------------------
class Node:
    def __init__(self, value, parents=(), local=(), name=""):
        self.value, self.parents, self.local, self.name, self.grad = value, parents, local, name, 0.0

    def __add__(self, o):
        return Node(self.value + o.value, (self, o), (1.0, 1.0), "+")

    def __mul__(self, o):
        return Node(self.value * o.value, (self, o), (o.value, self.value), "*")

    def sigmoid(self):
        s = 1.0 / (1.0 + math.exp(-self.value))
        return Node(s, (self,), (s * (1.0 - s),), "sigmoid")

    def exp(self):
        e = math.exp(self.value)
        return Node(e, (self,), (e,), "exp")

    def backward(self, accumulate=True):
        order, seen = [], set()

        def visit(n):
            if id(n) in seen:
                return
            seen.add(id(n))
            for p in n.parents:
                visit(p)
            order.append(n)

        visit(self)
        for n in order:
            n.grad = 0.0
        self.grad = 1.0
        for n in reversed(order):
            for p, loc in zip(n.parents, n.local):
                if accumulate:
                    p.grad += n.grad * loc
                else:
                    p.grad = n.grad * loc
        return order


def lesson_function():
    x, y, z = Node(2.0, name="x"), Node(-1.0, name="y"), Node(0.0, name="z")
    v3 = x + y
    v5 = z.sigmoid()
    v6 = v3 * v5
    v7 = x * y
    v8 = v7.exp()
    L = v6 + v8
    return x, y, z, v3, v5, v6, v7, v8, L


def paths_function():
    x, y = Node(3.0, name="x"), Node(2.0, name="y")
    v3 = x * y
    return x, y, v3 + x


def run_lesson(accumulate):
    x, y, z, v3, v5, v6, v7, v8, L = lesson_function()
    L.backward(accumulate)
    return x.grad, y.grad, z.grad


def run_paths(accumulate):
    x, y, L = paths_function()
    L.backward(accumulate)
    return x.grad, y.grad


def f(a, b, c):
    return (a + b) / (1.0 + math.exp(-c)) + math.exp(a * b)


def box(ax, cx, cy, w, h, lines, face, edge, colours=None):
    ax.add_patch(FancyBboxPatch((cx - w / 2, cy - h / 2), w, h, boxstyle="round,pad=0,rounding_size=0.25", facecolor=face, edgecolor=edge, linewidth=1.6, zorder=3))
    n = len(lines)
    for i, text in enumerate(lines):
        y = cy + h / 2 - (i + 0.62) * h / n
        ax.text(cx, y, text, ha="center", va="center", fontsize=11.5, fontweight="bold" if i == 0 else "normal", color=(colours or {}).get(i, INK), zorder=4)


def graph_walk():
    x, y, z, v3, v5, v6, v7, v8, L = lesson_function()
    L.backward()
    assert (round(L.value, 6), round(x.grad, 6), round(y.grad, 6), round(z.grad, 6)) == (0.635335, 0.364665, 0.770671, 0.25)
    nodes = {  # name: (column, row y, box lines)
        "z": (0, 6.45, ("z  (v4)", f"value {z.value:.4f}", f"adj {z.grad:.4f}")),
        "x": (0, 4.0, ("x  (v1)", f"value {x.value:.4f}", f"adj {x.grad:.4f}")),
        "y": (0, 1.2, ("y  (v2)", f"value {y.value:.4f}", f"adj {y.grad:.4f}")),
        "v5": (1, 6.45, ("v5 = σ(z)", f"value {v5.value:.4f}", f"adj {v5.grad:.4f}")),
        "v3": (1, 4.0, ("v3 = x + y", f"value {v3.value:.4f}", f"adj {v3.grad:.4f}")),
        "v7": (1, 1.2, ("v7 = x · y", f"value {v7.value:.4f}", f"adj {v7.grad:.4f}")),
        "v6": (2, 5.3, ("v6 = v3 · v5", f"value {v6.value:.4f}", f"adj {v6.grad:.4f}")),
        "v8": (2, 1.2, ("v8 = exp(v7)", f"value {v8.value:.4f}", f"adj {v8.grad:.4f}")),
        "v9": (3, 3.2, ("v9 = v6 + v8", f"value {L.value:.4f}", f"adj {L.grad:.4f}")),
    }
    cx = {0: 1.45, 1: 4.85, 2: 8.25, 3: 11.65}
    edges = [("z", "v5"), ("v5", "v6"), ("x", "v3"), ("y", "v3"), ("x", "v7"), ("y", "v7"), ("v3", "v6"), ("v7", "v8"), ("v6", "v9"), ("v8", "v9")]
    fig = style.new_figure(7.4, 6.0)
    style.heading(fig, "One graph, forward values and adjoints", "f(x, y, z) = (x + y)·σ(z) + exp(x·y) at x = 2, y = −1, z = 0")
    ax = fig.add_axes([0.02, 0.2, 0.96, 0.66])
    ax.set_xlim(0, 13.1)
    ax.set_ylim(0, 7.35)
    ax.set_aspect("equal")
    ax.axis("off")
    w, h = 2.75, 1.75
    for a, b in edges:
        ca, ya, _ = nodes[a]
        cb, yb, _ = nodes[b]
        colour, lw = (AMBER_TEXT, 3.0) if (a, b) == ("x", "v3") else (RED, 3.0) if (a, b) == ("x", "v7") else (SUBTLE, 1.6)
        ax.add_patch(FancyArrowPatch((cx[ca] + w / 2, ya), (cx[cb] - w / 2, yb), arrowstyle="-|>", mutation_scale=14, color=colour, linewidth=lw, zorder=1, shrinkA=0, shrinkB=0))
    for name, (col, row, lines) in nodes.items():
        special = name == "x"
        box(ax, cx[col], row, w, h, lines, TINT if special else PAPER, AMBER_TEXT if special else SUBTLE, {2: AMBER_TEXT} if special else {2: MUTED})
    first, second = v3.grad * 1.0, v8.grad * 0.0 + v7.grad * y.value
    assert round(first, 6) == 0.5 and round(second, 6) == -0.135335
    minus = lambda v: f"{v:.4f}".replace("-", "−")
    fig.text(0.04, 0.125, f"x is used twice, so it receives two terms: {minus(first)} (amber road, via x + y)", fontsize=12, color=INK, ha="left", va="center")
    fig.text(0.04, 0.085, f"and {minus(second)} (red road, via x · y). They add up to {minus(x.grad)}.", fontsize=12, color=INK, ha="left", va="center")
    fig.text(0.04, 0.04, "Adding the contributions of all the uses of a node is the sum over its children.", fontsize=12, color=MUTED, ha="left", va="center")
    style.save(fig, OUT / "graph-walk.svg", "The computation graph of f(x, y, z) with forward values and adjoints",
               "Nine nodes in four columns. Forward values: x 2, y -1, z 0, v3 = x + y 1, v5 = sigmoid(z) 0.5, v6 = v3 times v5 0.5, v7 = x times y -2, v8 = exp(v7) 0.135335, v9 = v6 + v8 0.635335. "
               "Adjoints: v9 1, v8 1, v7 0.135335, v6 1, v5 1, v3 0.5, z 0.25, y 0.770671, x 0.364665. The node x has two outgoing edges, to v3 and to v7, drawn in two colours: it receives 0.5 and -0.135335, which add to 0.364665.")


def finite_difference_error():
    exact = 1.0 / 2.0 + (-1.0) * math.exp(-2.0)  # d/dx of f at (2, -1, 0): sigma(0) + y * exp(x*y)
    hs = [10.0 ** -k for k in range(1, 13)]
    forward, central = [], []
    for h in hs:
        forward.append(abs((f(2.0 + h, -1.0, 0.0) - f(2.0, -1.0, 0.0)) / h - exact))
        central.append(abs((f(2.0 + h, -1.0, 0.0) - f(2.0 - h, -1.0, 0.0)) / (2 * h) - exact))
    x, y, z, v3, v5, v6, v7, v8, L = lesson_function()
    L.backward()
    reverse_error = abs(x.grad - exact)
    assert abs(forward[0] - 6.547e-3) < 5e-6 and abs(central[1] - 2.256e-6) < 5e-9  # the first rows of the lesson's output
    best = int(np.argmin(central))
    fig = style.new_figure(7, 5.2)
    style.heading(fig, "The slow way: error against the step h", "df/dx of the lesson's f at (2, −1, 0), a nudge of size h")
    ax = fig.add_axes([0.13, 0.13, 0.82, 0.68])
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.loglog(hs, forward, "-o", color=AMBER_TEXT, lw=2.6, markersize=6, label="forward difference")
    ax.loglog(hs, central, "-o", color=INK, lw=2.6, markersize=6, label="central difference")
    ax.axhline(max(reverse_error, 1e-17), color=RED, lw=2.2, ls="--")
    assert reverse_error <= 2.2e-16  # the reverse sweep is exact to double precision here; the line is drawn at 1e-17 only because a log axis cannot show 0
    ax.text(0.7e-1, max(reverse_error, 1e-17) * 4, "reverse sweep: no error at double precision", color=RED, fontsize=12, fontweight="bold", ha="left", va="bottom")
    ax.set_xlabel("step h")
    ax.set_ylabel("absolute error")
    ax.set_ylim(5e-18, 3e-2)
    ax.invert_xaxis()
    ax.legend(loc="upper center", frameon=False, fontsize=12, ncol=2)
    ax.annotate(f"best central step:\nh = 1e-{best + 1}, error {central[best]:.1e}", xy=(hs[best], central[best]), xytext=(3e-3, 3e-15), fontsize=12, color=INK,
                arrowprops={"arrowstyle": "-|>", "color": INK, "lw": 1.3})
    ax.text(3e-10, 3e-12, "below this, rounding takes over", fontsize=12, color=MUTED, ha="center")
    style.save(fig, OUT / "finite-difference-error.svg", "Error of finite differences against the step size",
               f"Log-log chart of the absolute error of the forward and the central difference estimate of df/dx for h from 1e-1 to 1e-12. The forward error falls with h until about 1e-7, the central error until about 1e-5 or 1e-6, where it is near 1e-12; "
               f"below that rounding makes both grow again to about 4e-5 at h = 1e-12. A dashed line at the bottom marks the reverse sweep, whose error is zero to double precision.")


def overwrite_vs_add():
    def slow(fn, point):
        out = []
        for i in range(len(point)):
            up, down = list(point), list(point)
            up[i] += 1e-6
            down[i] -= 1e-6
            out.append((fn(*up) - fn(*down)) / 2e-6)
        return out

    def g(a, b):
        return a * b + a

    lesson = (slow(f, [2.0, -1.0, 0.0]), list(run_lesson(True)), list(run_lesson(False)))
    paths = (slow(g, [3.0, 2.0]), list(run_paths(True)), list(run_paths(False)))
    assert [round(v, 6) for v in lesson[2]] == [0.5, 0.5, 0.25] and [round(v, 6) for v in paths[2]] == [2.0, 3.0]
    assert [round(v, 6) for v in lesson[1]] == [0.364665, 0.770671, 0.25] and [round(v, 6) for v in paths[1]] == [3.0, 3.0]
    fig = style.new_figure(7, 5.0)
    style.heading(fig, "Adding versus overwriting at a node with two uses", "The same walk; only += becomes =")
    axes = [fig.add_axes([0.09, 0.12, 0.50, 0.62]), fig.add_axes([0.70, 0.12, 0.27, 0.62])]
    for ax, (title, names, data) in zip(axes, (("f(x, y, z) at (2, −1, 0)", "xyz", lesson), ("x·y + x at (3, 2)", "xy", paths))):
        n = len(names)
        pos = np.arange(n)
        for k, (label, colour, edge) in enumerate((("slow way", RULE, SUBTLE), ("add  +=", AMBER, AMBER_TEXT), ("overwrite  =", RED, INK))):
            bars = ax.bar(pos + (k - 1) * 0.27, data[k], width=0.25, color=colour, edgecolor=edge, label=label)
            if n == 2:
                for rect, value in zip(bars, data[k]):
                    ax.text(rect.get_x() + rect.get_width() / 2, rect.get_height() + 0.05, f"{value:.0f}", ha="center", va="bottom", fontsize=11, color=INK)
        ax.set_xticks(pos)
        ax.set_xticklabels([f"d/d{c}" for c in names])
        ax.set_title(title, fontsize=12, loc="left")
        ax.grid(True, axis="y")
        ax.set_axisbelow(True)
    axes[0].set_ylim(0, 1.0)
    axes[1].set_ylim(0, 3.7)
    axes[0].legend(loc="upper right", frameon=False, fontsize=11, bbox_to_anchor=(1.0, 1.0))
    style.save(fig, OUT / "overwrite-vs-add.svg", "Gradients with += and with = at nodes that have two uses",
               "Two bar charts. For f(x, y, z) at (2, -1, 0) the slow way and the add version give 0.3647, 0.7707 and 0.25 for x, y and z; the overwrite version gives 0.5, 0.5 and 0.25: the exp branch is lost. "
               "For x times y plus x at (3, 2) the slow way and the add version give 3 and 3; the overwrite version gives 2 and 3: the direct use of x is lost.")


def sweeps_needed():
    # the counts of the lesson's third workflow (reverse mode needs one sweep per output, forward mode one per input)
    left = {"forward mode": 1000, "reverse mode": 1}
    right = {"forward mode": 2, "reverse mode": 1000}
    fig = style.new_figure(7, 4.6)
    style.heading(fig, "Sweeps needed to get the whole Jacobian", "Counted in the lesson's third workflow; the two modes agree to 1e-12")
    axes = [fig.add_axes([0.1, 0.13, 0.38, 0.6]), fig.add_axes([0.6, 0.13, 0.38, 0.6])]
    for ax, (title, data) in zip(axes, (("1000 inputs, 1 output", left), ("2 inputs, 1000 outputs", right))):
        keys = list(data)
        bars = ax.bar(keys, [data[k] for k in keys], color=[AMBER, RULE], edgecolor=[AMBER_TEXT, SUBTLE], width=0.6)
        ax.set_yscale("log")
        ax.set_ylim(0.6, 4000)
        ax.set_title(title, fontsize=12, loc="left")
        ax.grid(True, axis="y")
        ax.set_axisbelow(True)
        for rect, value in zip(bars, data.values()):
            ax.text(rect.get_x() + rect.get_width() / 2, value * 1.25, f"{value:,}", ha="center", va="bottom", fontsize=12, fontweight="bold", color=INK)
    axes[0].set_ylabel("sweeps")
    style.save(fig, OUT / "sweeps-needed.svg", "Forward and reverse sweeps needed for a full Jacobian",
               "Two bar charts on a log scale. With 1000 inputs and one output, forward mode needs 1000 sweeps and reverse mode 1. With 2 inputs and 1000 outputs, forward mode needs 2 sweeps and reverse mode 1000.")


if __name__ == "__main__":
    graph_walk()
    finite_difference_error()
    overwrite_vs_add()
    sweeps_needed()
