"""Figures of content/neural-networks/00-perceptrons-mlps-and-backpropagation/08-micrograd-building-autograd-from-scratch.

Needs numpy and matplotlib. Nothing here is typed in by hand: the numbers drawn are computed by the lesson's own engine (n00_08_engine.py), and every
figure asserts the values that the lesson's programs print.

    python scripts/figures/nn/n00_08_autograd.py
"""
import random
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parents[1] / "figures" / "ml"))
import matplotlib.pyplot as plt
import n00_08_engine as eng
import style
from matplotlib.patches import FancyBboxPatch
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, RULE, SUBTLE, TINT

MODULE = style.ROOT / "content/neural-networks/00-perceptrons-mlps-and-backpropagation/08-micrograd-building-autograd-from-scratch"
OUT = MODULE / "images"
style.setup()
GREEN = "#2f6b3a"


def fmt(x):
    return f"{x:g}"


def node(ax, x, y, title, value, grad, w=0.27, h=0.13, wrong=False):
    """A box with the name and forward value on top and the gradient below, in amber."""
    ax.add_patch(FancyBboxPatch((x - w / 2, y - h / 2), w, h, boxstyle="round,pad=0,rounding_size=0.02", facecolor=PAPER, edgecolor=RED if wrong else INK, linewidth=1.8, zorder=3))
    ax.text(x, y + h * 0.14, f"{title} = {fmt(value)}", ha="center", va="center", fontsize=12.5, color=INK, fontweight="bold", zorder=4)
    ax.text(x, y - h * 0.26, f"grad {fmt(grad)}", ha="center", va="center", fontsize=12.5, color=RED if wrong else AMBER_TEXT, fontweight="bold", zorder=4)


def edge(ax, p, q, color=RULE, lw=2.0, h=0.065, rad=0.0, z=1):
    """A line between the bottom of box p and the top of box q."""
    ax.annotate("", xy=(q[0], q[1] + h), xytext=(p[0], p[1] - h), arrowprops={"arrowstyle": "-|>", "color": color, "lw": lw, "shrinkA": 1, "shrinkB": 1, "connectionstyle": f"arc3,rad={rad}"}, zorder=z)


def canvas(width, height, title, subtitle):
    fig = style.new_figure(width, height)
    style.heading(fig, title, subtitle)
    ax = fig.add_axes([0.02, 0.02, 0.96, 0.84])
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")
    return fig, ax


def tape_figure():
    a, b = eng.Value(3), eng.Value(4)
    c = a * b
    d = a * a
    loss = c + d
    eng.backward(loss)
    assert (loss.data, c.data, d.data, a.grad, b.grad, c.grad, d.grad) == (21, 12, 9, 10, 3, 1, 1)
    fig, ax = canvas(7, 6.3, "Forward fills in the values, backward the gradients", "L = a*b + a*a at a = 3, b = 4   (a is used twice)")
    P = {"a": (0.27, 0.88), "b": (0.76, 0.88), "d": (0.27, 0.55), "c": (0.76, 0.55), "L": (0.62, 0.22)}
    node(ax, *P["a"], "a", a.data, a.grad)
    node(ax, *P["b"], "b", b.data, b.grad)
    node(ax, *P["d"], "d = a*a", d.data, d.grad, w=0.34)
    node(ax, *P["c"], "c = a*b", c.data, c.grad, w=0.34)
    node(ax, *P["L"], "L = c + d", loss.data, loss.grad, w=0.40)
    edge(ax, P["a"], P["d"])
    edge(ax, P["a"], P["c"])
    edge(ax, P["b"], P["c"])
    edge(ax, P["d"], P["L"])
    edge(ax, P["c"], P["L"])
    # what each use sends back, drawn at the arrows
    note = {"fontsize": 12.5, "fontweight": "bold", "color": AMBER_TEXT, "ha": "center", "va": "center", "zorder": 5,
            "bbox": {"boxstyle": "round,pad=0.2", "facecolor": TINT, "edgecolor": "none"}}
    ax.text(0.27, 0.72, "+3 +3 = 6", **note)           # d = a*a sends b-less: other.data * 1 twice
    ax.text(0.54, 0.76, "+4", **note)                  # c = a*b sends b.data to a
    ax.text(0.80, 0.72, "+3", **note)                  # c = a*b sends a.data to b
    ax.text(0.40, 0.40, "+1", **note)
    ax.text(0.73, 0.40, "+1", **note)
    ax.text(0.03, 0.045, "Amber labels: what each use adds to a gradient (+=).\na gets 4 from c and 3 + 3 from d, so its gradient is 10.", fontsize=12, color=MUTED, ha="left", va="center")
    style.save(fig, OUT / "tape-forward-and-backward.svg", "Forward and backward through L = a*b + a*a",
               "A graph of five nodes. The inputs a = 3 and b = 4 feed c = a*b = 12 and d = a*a = 9, which feed L = 21. Backward, L has gradient 1, so c and d "
               "get 1; c adds 4 to a and 3 to b, and d adds 3 twice to a, so a ends with gradient 10 and b with 3.")


def order_figure():
    def build(first_is_g):
        w, v = eng.Value(3), eng.Value(2)
        h = w * v
        g = h * h
        e = g + h if first_is_g else h + g
        return w, v, h, g, e

    def preorder(root):
        order, seen = [], set()

        def visit(n):
            if id(n) not in seen:
                seen.add(id(n))
                order.append(n)
                for p in n._parents:
                    visit(p)

        visit(root)
        return order

    w, v, h, g, e = build(False)
    names = {id(e): "e", id(g): "g", id(h): "h", id(w): "w", id(v): "v"}
    right_order = list(reversed(eng.topological_order(e)))
    eng.backward(e, right_order)
    right = {"w": w, "v": v, "h": h, "g": g, "e": e}
    assert (w.grad, v.grad, h.grad, g.grad) == (26, 39, 13, 1) and (h.data, g.data, e.data) == (6, 36, 42)
    right_text = " ".join(names[id(n)] for n in right_order)
    right_result = (w.grad, v.grad)
    w, v, h, g, e = build(False)
    names = {id(e): "e", id(g): "g", id(h): "h", id(w): "w", id(v): "v"}
    wrong_order = preorder(e)
    eng.backward(e, wrong_order)
    wrong_text = " ".join(names[id(n)] for n in wrong_order)
    wrong_result = (w.grad, v.grad)
    assert wrong_result == (2, 3), wrong_result
    fig, ax = canvas(7, 6.6, "The order of the sweep decides the gradient", "e = h + g = w*v + (w*v)^2 at w = 3, v = 2: h is used by g = h*h and by e")
    P = {"w": (0.24, 0.88), "v": (0.62, 0.88), "h": (0.43, 0.65), "g": (0.24, 0.43), "e": (0.43, 0.21)}
    for key, (title, wd) in {"w": ("w", 0.26), "v": ("v", 0.26), "h": ("h = w*v", 0.32), "g": ("g = h*h", 0.32), "e": ("e = h + g", 0.36)}.items():
        node(ax, *P[key], title, right[key].data, right[key].grad, w=wd, h=0.10)
    for p, q in (("w", "h"), ("v", "h"), ("h", "g"), ("g", "e")):
        edge(ax, P[p], P[q], h=0.05)
    edge(ax, P["h"], P["e"], h=0.05, rad=-0.3)
    ax.text(0.80, 0.55, "gradients shown:\nreverse-topological\nsweep", fontsize=12, color=MUTED, ha="center", va="center")
    for k, (head, order_text, result, ok) in enumerate((("reverse-topological", right_text, right_result, True), ("pre-order walk", wrong_text, wrong_result, False))):
        x0 = 0.02 + k * 0.50
        ax.add_patch(FancyBboxPatch((x0, 0.01), 0.46, 0.13, boxstyle="round,pad=0,rounding_size=0.015", facecolor=TINT if ok else "#f4dcd6", edgecolor=RULE, linewidth=1.2, zorder=1))
        ax.text(x0 + 0.02, 0.112, head, fontsize=12, fontweight="bold", color=INK, va="center")
        ax.text(x0 + 0.02, 0.07, "order: " + order_text, fontsize=12, color=INK, va="center")
        ax.text(x0 + 0.02, 0.03, f"dw {result[0]:g}, dv {result[1]:g}  " + ("right" if ok else "wrong"), fontsize=12, fontweight="bold", color=GREEN if ok else RED, va="center")
    style.save(fig, OUT / "order-of-the-sweep.svg", "Why the order of the backward sweep matters",
               "A graph where h = w*v is used twice, by g = h*h and by e = h + g. Visiting the nodes in reverse topological order gives the right gradients, dw 26 and "
               "dv 39. A pre-order walk visits h before g has sent its share to h, and gives dw 2 and dv 3.")


def cost_figure():
    rows = []
    for sizes in ([2, 4, 4, 1], [2, 8, 8, 1], [2, 16, 16, 1], [2, 32, 32, 1]):
        net = eng.MLP(sizes, random.Random(0))
        loss = net([1.0, -2.0])
        graph = len(eng.topological_order(loss))
        params = len(net.parameters())
        rows.append((sizes, params, graph, 2 * params * graph, 2 * graph))
    assert rows[0][1] == 37
    print("network            parameters  Values in graph  finite differences  autograd (forward + backward)")
    for sizes, p, f, num, rev in rows:
        print(f"{'-'.join(map(str, sizes)):<18}{p:>10}{f:>17}{num:>20}{rev:>31}")
    fig = style.new_figure(7, 5.0)
    style.heading(fig, "Counting node evaluations for one full gradient", "One input, one scalar loss, four network sizes")
    ax = fig.add_axes([0.14, 0.14, 0.82, 0.68])
    ps = [r[1] for r in rows]
    ax.loglog(ps, [r[3] for r in rows], marker="o", ms=9, lw=3, color=RED, label="finite differences: 2 passes per parameter")
    ax.loglog(ps, [r[4] for r in rows], marker="s", ms=9, lw=3, color=AMBER_TEXT, label="autograd: one forward, one backward")
    ax.grid(True, which="major")
    ax.set_axisbelow(True)
    ax.set_xlabel("parameters")
    ax.set_ylabel("node evaluations")
    ax.legend(frameon=False, loc="upper left", fontsize=12)
    ratio = rows[-1][3] / rows[-1][4]
    ax.annotate("", xy=(ps[-1], rows[-1][4]), xytext=(ps[-1], rows[-1][3]), arrowprops={"arrowstyle": "<|-|>", "color": MUTED, "lw": 1.5})
    ax.text(ps[-1] * 0.85, (rows[-1][3] * rows[-1][4]) ** 0.5, f"{ratio:.0f} times more\nat {ps[-1]} parameters", fontsize=12, color=INK, ha="right", va="center")
    style.save(fig, OUT / "cost-of-a-gradient.svg", "Cost of a full gradient: finite differences against autograd",
               f"Log-log chart. For networks with {ps[0]} to {ps[-1]} parameters, finite differences need two forward passes per parameter, while autograd needs one "
               f"forward and one backward sweep. The gap equals the number of parameters: {ratio:.0f} times at {ps[-1]}.")


def curve_figure():
    history, ys = eng.train()
    assert f"{history[0][0]:.5f}" == "2.87130" and f"{history[60][0]:.5f}" == "0.00355"
    fig = style.new_figure(7, 5.4)
    style.heading(fig, "Training the 37-parameter network with our own autograd", "4 points, 60 steps of gradient descent, learning rate 0.08")
    ax = fig.add_axes([0.12, 0.60, 0.84, 0.28])
    ax.semilogy(range(61), [h[0] for h in history], color=AMBER_TEXT, lw=3)
    ax.grid(True, which="major")
    ax.set_axisbelow(True)
    ax.set_ylabel("loss")
    ax.set_xticklabels([])
    ax.annotate(f"{history[0][0]:.2f}", xy=(0, history[0][0]), xytext=(3, history[0][0]), fontsize=12, color=INK, va="center")
    ax.annotate(f"{history[60][0]:.4f}", xy=(60, history[60][0]), xytext=(47, history[60][0] * 3.5), fontsize=12, color=INK, va="center", arrowprops={"arrowstyle": "-|>", "color": MUTED})
    ax2 = fig.add_axes([0.12, 0.13, 0.84, 0.38])
    for k, color in enumerate((AMBER_TEXT, INK, MUTED, RED)):
        ax2.plot(range(61), [h[1][k] for h in history], color=color, lw=2.4)
        ax2.axhline(ys[k], color=color, lw=1, ls=(0, (4, 4)), alpha=0.6)
    ax2.set_ylim(-1.15, 1.15)
    ax2.grid(True)
    ax2.set_axisbelow(True)
    ax2.set_xlabel("step")
    ax2.set_ylabel("prediction")
    style.save(fig, OUT / "training-loss-and-predictions.svg", "Training a small network with the scalar autograd engine",
               "Top: the loss falls from 2.87 to 0.0036 over 60 steps, on a log scale. Bottom: the four predictions move from near 0 towards their targets of plus "
               "or minus 1, shown as dashed lines.")


if __name__ == "__main__":
    tape_figure()
    order_figure()
    cost_figure()
    curve_figure()
