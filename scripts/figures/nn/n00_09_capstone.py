"""Figures of content/neural-networks/00-perceptrons-mlps-and-backpropagation/09-capstone-mlp-from-scratch-in-numpy.

Needs numpy, matplotlib and scikit-learn. Nothing here is typed in by hand: the curves come from the lesson's own framework (n00_09_mlp.py, which is the
listing of section 1.5), and every figure asserts the numbers the lesson's programs print.

    python scripts/figures/nn/n00_09_capstone.py
"""
import json
import math
import random
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parents[1] / "figures" / "ml"))
import matplotlib.pyplot as plt
import n00_09_mlp as mlp
import numpy as np
import style
from matplotlib.patches import FancyBboxPatch
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, RULE, SUBTLE, TINT

MODULE = style.ROOT / "content/neural-networks/00-perceptrons-mlps-and-backpropagation/09-capstone-mlp-from-scratch-in-numpy"
OUT = MODULE / "images"
DATA_JS = style.ROOT / "webapp/src/lib/play/ml/digitsCurvesData.js"
style.setup()
GREEN = "#2f6b3a"
BLUE = "#2b5f8a"
PLUM = "#6b3f78"


def canvas(width, height, title, subtitle):
    fig = style.new_figure(width, height)
    style.heading(fig, title, subtitle)
    ax = fig.add_axes([0.02, 0.02, 0.96, 0.84])
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")
    return fig, ax


def box(ax, cx, cy, w, h, lines, face=PAPER, edge=INK, size=12):
    ax.add_patch(FancyBboxPatch((cx - w / 2, cy - h / 2), w, h, boxstyle="round,pad=0,rounding_size=0.018", facecolor=face, edgecolor=edge, linewidth=1.6, zorder=3))
    n = len(lines)
    for i, (text, weight, color) in enumerate(lines):
        ax.text(cx, cy + (n - 1) * 0.5 * 0.034 - i * 0.034, text, ha="center", va="center", fontsize=size, fontweight=weight, color=color, zorder=4)


def shapes_figure():
    fig, ax = canvas(7, 7.4, "What flows through the layers, and its shape", "a batch of B images through a 64-32-10 network and back")
    ys = [0.90, 0.72, 0.54, 0.36, 0.18]
    left = [
        ("X", "(B, 64)  the pixels"),
        ("Z1 = X W1 + b1", "(B, 32)"),
        ("A1 = ReLU(Z1)", "(B, 32)"),
        ("Z2 = A1 W2 + b2", "(B, 10)  the logits"),
        ("loss", "one number, the mean over B"),
    ]
    right = [
        ("", ""),
        ("dW1 = X^T dZ1   (64, 32)", "db1 = column sums of dZ1   (32,)"),
        ("dZ1 = dA1 * (Z1 > 0)", "(B, 32)"),
        ("dA1 = dZ2 W2^T   (B, 32)", "dW2 = A1^T dZ2   (32, 10)"),
        ("dZ2 = (P - Y) / B", "(B, 10), db2 = its column sums"),
    ]
    for (title, shape), y in zip(left, ys):
        box(ax, 0.23, y, 0.40, 0.11, [(title, "bold", INK), (shape, "normal", MUTED)])
    for k in range(4):
        ax.annotate("", xy=(0.23, ys[k + 1] + 0.058), xytext=(0.23, ys[k] - 0.058), arrowprops={"arrowstyle": "-|>", "color": INK, "lw": 2.0, "shrinkA": 1, "shrinkB": 1}, zorder=2)
    for k in range(4, 0, -1):
        (a, b), y = right[k], ys[k]
        box(ax, 0.74, y, 0.48, 0.11, [(a, "bold", AMBER_TEXT), (b, "normal", AMBER_TEXT)], face=TINT, edge=AMBER)
        if k < 4:
            ax.annotate("", xy=(0.74, ys[k] - 0.058), xytext=(0.74, ys[k + 1] + 0.058), arrowprops={"arrowstyle": "-|>", "color": AMBER, "lw": 2.0, "shrinkA": 1, "shrinkB": 1}, zorder=2)
    ax.annotate("", xy=(0.495, ys[4]), xytext=(0.43, ys[4]), arrowprops={"arrowstyle": "-|>", "color": AMBER, "lw": 2.0, "shrinkA": 1, "shrinkB": 1}, zorder=2)
    ax.text(0.23, 0.055, "forward: values go down", fontsize=12, color=INK, ha="center", fontweight="bold")
    ax.text(0.74, 0.055, "backward: gradients come up", fontsize=12, color=AMBER_TEXT, ha="center", fontweight="bold")
    ax.text(0.5, 0.0, "Every gradient has the shape of the thing it belongs to.", fontsize=12, color=MUTED, ha="center")
    style.save(fig, OUT / "shapes-through-the-layers.svg", "The shapes that flow through a two-layer network and back",
               "On the left, the forward pass for a batch of B images: X has shape B by 64, Z1 and A1 are B by 32, the logits Z2 are B by 10 and the loss is one number. "
               "On the right, the backward pass in the opposite order: dZ2 = (P - Y) / B, then dW2, db2 and dA1, then dZ1, then dW1 and db1, each with the shape of the thing it belongs to.")


def pure_python_spread(scale, width=64, depth=10, batch=16, seed=0):
    """The root mean square of the activations after each layer: the program d_init_scale.py of the lesson, line for line."""
    rng = random.Random(seed)
    x = [[rng.gauss(0, 1) for _ in range(width)] for _ in range(batch)]
    spreads = []
    for _ in range(depth):
        W = [[rng.gauss(0, scale) for _ in range(width)] for _ in range(width)]
        x = [[max(0.0, sum(row[j] * W[j][k] for j in range(width))) for k in range(width)] for row in x]
        values = [v for row in x for v in row]
        spreads.append(math.sqrt(sum(v * v for v in values) / len(values)))
    return spreads


def init_figure():
    runs = [("0.01", 0.01, RED), ("1/sqrt(n) = 0.125", 1 / math.sqrt(64), BLUE), ("He: sqrt(2/n) = 0.177", math.sqrt(2 / 64), GREEN), ("0.4", 0.4, PLUM)]
    spreads = {name: pure_python_spread(scale) for name, scale, _ in runs}
    # the numbers the lesson's program prints
    printed = {"0.01": (0.0576, 0.0033, 0.0000, 0.0), "1/sqrt(n) = 0.125": (0.7199, 0.5225, 0.2068, 0.0280), "He: sqrt(2/n) = 0.177": (1.0181, 1.0449, 1.1698, 0.8957), "0.4": (2.3037, 5.3499, 69.3893, 3151.5351)}
    for name, (l1, l2, l5, l10) in printed.items():
        s = spreads[name]
        assert (round(s[0], 4), round(s[1], 4), round(s[4], 4), round(s[9], 4)) == (l1, l2, l5, round(l10, 4)), (name, s)
    fig = style.new_figure(7, 5.0)
    style.heading(fig, "Ten ReLU layers: does the signal survive?", "width 64, weights drawn with four different scales; the input has size 1")
    ax = fig.add_axes([0.14, 0.14, 0.80, 0.66])
    ax.set_yscale("log")
    layers = np.arange(1, 11)
    for name, _, color in runs:
        values = [max(v, 1e-12) for v in spreads[name]]
        ax.plot(layers, values, color=color, linewidth=2.6, marker="o", markersize=5, label=name)
    ax.axhline(1.0, color=SUBTLE, linewidth=1.1, linestyle=(0, (4, 3)))
    ax.set_ylim(1e-12, 1e5)
    ax.set_xticks(layers)
    ax.set_xlabel("layer")
    ax.set_ylabel("size of the activations (rms)")
    ax.grid(axis="y")
    ax.legend(loc="upper center", ncol=2, frameon=False, fontsize=11.5, bbox_to_anchor=(0.5, 1.0), handlelength=1.6, columnspacing=1.2)
    ax.text(10.1, 1.15, "1", color=MUTED, fontsize=12, va="bottom", ha="left")
    style.save(fig, OUT / "signal-through-ten-layers.svg", "How far a signal gets through ten ReLU layers for four weight scales",
               "On a log scale, the size of the activations after each of ten layers of width 64. With weights of scale 0.01 the signal is below 0.0001 by layer 5; with 1/sqrt(n) it halves "
               "about every two layers and is 0.03 at layer 10; with He initialisation, sqrt(2/n), it stays near 1; with scale 0.4 it grows to about 3,000.")


def read_precomputed():
    text = DATA_JS.read_text(encoding="utf-8")
    return json.loads(text[text.index("= ") + 2:text.rindex(";")])


def curves_figure():
    data = read_precomputed()
    full = mlp.load_data(data["seed"])
    colors = [RED, AMBER_TEXT, GREEN, BLUE, PLUM]
    fig = style.new_figure(7, 6.2)
    style.heading(fig, "Learning rate and width on the digits", "64-H-10, mini-batches of 64, 40 epochs; test images")
    ax = fig.add_axes([0.13, 0.50, 0.82, 0.32])
    for lr, color in zip(data["learningRates"], colors):
        _, history = mlp.train(hidden=32, lr=lr, epochs=data["epochs"], batch=data["batch"], seed=data["seed"], data=full)
        run = data["runs"][f"{lr:g}|32"]
        assert [round(row[2], 4) for row in history] == run["testLoss"], lr          # the same numbers the lab replays
        ax.plot([row[0] for row in history], np.minimum([row[2] for row in history], 3.0), color=color, linewidth=2.4, label=f"lr {lr:g}")
    ax.set_ylim(0, 3.0)
    ax.set_xlabel("epoch")
    ax.set_ylabel("test loss (H = 32)")
    ax.grid(axis="y")
    ax.legend(loc="lower left", bbox_to_anchor=(0.0, 1.0), ncol=5, frameon=False, fontsize=11.5, handlelength=1.2, columnspacing=0.9, borderaxespad=0.2)
    hax = fig.add_axes([0.13, 0.09, 0.82, 0.27])
    grid = np.array([[data["runs"][f"{lr:g}|{h}"]["testAcc"][-1] for lr in data["learningRates"]] for h in data["hiddenSizes"]])
    hax.imshow(grid, cmap="YlOrBr", vmin=0, vmax=1.6, aspect="auto")
    for i in range(grid.shape[0]):
        for j in range(grid.shape[1]):
            hax.text(j, i, f"{grid[i, j] * 100:.0f}%", ha="center", va="center", fontsize=12, fontweight="bold", color=INK)
    hax.set_xticks(range(len(data["learningRates"])), [f"{lr:g}" for lr in data["learningRates"]])
    hax.set_yticks(range(len(data["hiddenSizes"])), [str(h) for h in data["hiddenSizes"]])
    hax.set_xlabel("learning rate")
    hax.set_ylabel("hidden units")
    for spine in hax.spines.values():
        spine.set_visible(False)
    hax.tick_params(length=0)
    fig.text(0.04, 0.395, "Test accuracy at epoch 40", fontsize=12, fontweight="bold", color=INK)
    style.save(fig, OUT / "learning-rate-and-width.svg", "Test loss for five learning rates, and test accuracy for 20 settings",
               "Top: the test loss of a 64-32-10 network over 40 epochs for learning rates 0.01 to 1.0. 0.01 and 0.03 are slow, 0.1 and 0.3 settle near 0.12 to 0.15, and 1.0 bounces "
               "and ends near 1.4. Bottom: the test accuracy after 40 epochs for four widths and five learning rates, from 10% (nothing learned) to 97%.")


def optimizers_figure():
    full = mlp.load_data()
    runs = [("SGD, lr 0.3", dict(optimizer="sgd", lr=0.3), BLUE), ("SGD, momentum 0.9, lr 0.1", dict(optimizer="sgd", lr=0.1, momentum=0.9), AMBER_TEXT), ("AdamW, lr 0.003", dict(optimizer="adamw", lr=0.003), GREEN)]
    fig = style.new_figure(7, 6.0)
    style.heading(fig, "Three optimisers on the same network", "64-32-10 on the digits, mini-batches of 64, same start, same data order")
    top = fig.add_axes([0.13, 0.54, 0.82, 0.30])
    bottom = fig.add_axes([0.13, 0.11, 0.82, 0.30])
    finals = {}
    for label, kwargs, color in runs:
        _, history = mlp.train(hidden=32, epochs=40, data=full, **kwargs)
        epochs = [row[0] for row in history]
        top.plot(epochs, [row[1] for row in history], color=color, linewidth=2.4, label=label)
        bottom.plot(epochs, [row[4] * 100 for row in history], color=color, linewidth=2.4)
        finals[label] = (round(history[-1][1], 4), round(history[-1][4], 4))
    print("final (train loss, test accuracy):", finals)
    assert finals["SGD, lr 0.3"] == (0.0617, 0.9689) and finals["AdamW, lr 0.003"] == (0.0429, 0.9711), finals
    top.set_yscale("log")
    top.set_ylim(1e-3, 3)
    top.set_ylabel("train loss")
    top.set_xticklabels([])
    top.grid(axis="y")
    top.legend(loc="lower left", frameon=False, fontsize=11.5, handlelength=1.4)
    bottom.set_ylim(0, 100)
    bottom.set_xlabel("epoch")
    bottom.set_ylabel("test accuracy (%)")
    bottom.grid(axis="y")
    style.save(fig, OUT / "three-optimisers.svg", "Training loss and test accuracy for SGD, SGD with momentum and AdamW",
               "Top: the training loss on a log scale over 40 epochs. Momentum and AdamW fall faster in the first epochs than plain SGD at learning rate 0.3. Bottom: test accuracy, "
               "which ends between 96.9% and 97.3% for all three.")


def bad_starts_figure():
    x_train, x_test, y_train, y_test = mlp.load_data()
    loss_fn = mlp.SoftmaxCrossEntropy()

    def make(init):
        rng = np.random.default_rng(0)
        if init == "constant 0.5":
            net = mlp.Sequential([mlp.Dense(64, 32, rng, "zero"), mlp.ReLU(), mlp.Dense(32, 10, rng, "zero")])
            for layer in (net.layers[0], net.layers[2]):
                layer.W[:] = 0.5
            return net
        return mlp.Sequential([mlp.Dense(64, 32, rng, init), mlp.ReLU(), mlp.Dense(32, 10, rng, init)])

    expected = {"zero": 0.102, "constant 0.5": 0.227, "small": 0.947, "xavier": 0.962, "he": 0.960}
    colors = {"zero": RED, "constant 0.5": PLUM, "small": AMBER_TEXT, "xavier": BLUE, "he": GREEN}
    fig = style.new_figure(7, 4.8)
    style.heading(fig, "The same network from five different starts", "64-32-10, SGD, learning rate 0.1; constant 0.5 is cut at 5 (peak 14.5)")
    ax = fig.add_axes([0.13, 0.14, 0.80, 0.66])
    for init in expected:
        net = make(init)
        rng = np.random.default_rng(1)
        opt = mlp.SGD(net.params(), lr=0.1)
        losses = [mlp.evaluate(net, loss_fn, x_train, y_train)[0]]
        for _ in range(30):
            order = rng.permutation(len(x_train))
            for start in range(0, len(order), 64):
                idx = order[start:start + 64]
                loss_fn.forward(net.forward(x_train[idx]), y_train[idx])
                net.backward(loss_fn.backward())
                opt.step()
            losses.append(mlp.evaluate(net, loss_fn, x_train, y_train)[0])
        accuracy = mlp.evaluate(net, loss_fn, x_test, y_test)[1]
        assert round(accuracy, 3) == expected[init], (init, accuracy)
        ax.plot(range(31), np.minimum(losses, 5.0), color=colors[init], linewidth=2.5, label=f"{init}: {accuracy * 100:.1f}%")
        if init == "constant 0.5":
            assert round(max(losses), 1) == 14.5, max(losses)
    ax.axhline(math.log(10), color=SUBTLE, linewidth=1.1, linestyle=(0, (4, 3)))
    ax.text(30, math.log(10) + 0.04, "ln 10", color=MUTED, fontsize=12, ha="right", va="bottom")
    ax.set_xlabel("epoch")
    ax.set_ylabel("training loss")
    ax.set_ylim(0, 5.2)
    ax.grid(axis="y")
    ax.legend(loc="upper right", frameon=False, fontsize=11.5, handlelength=1.4, title="start: test accuracy", title_fontsize=11.5)
    style.save(fig, OUT / "five-starts.svg", "Training loss from zero, constant, small, Xavier and He initial weights",
               "The training loss over 30 epochs. From all-zero weights the loss stays at ln 10 = 2.30 and the test accuracy is 10.2%. From all-0.5 weights it first jumps above 5 (the "
               "peak is 14.5) and ends near 2.0, with 22.7%. From small random weights (0.01), Xavier and He initialisation it falls towards 0.2 or less, with test accuracy 94.7%, 96.2% and 96.0%.")


if __name__ == "__main__":
    shapes_figure()
    init_figure()
    curves_figure()
    optimizers_figure()
    bad_starts_figure()
