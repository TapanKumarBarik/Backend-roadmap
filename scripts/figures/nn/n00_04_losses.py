"""Figures of content/neural-networks/00-perceptrons-mlps-and-backpropagation/04-loss-functions-mse-bce-softmax-cross-entropy.

Needs numpy, matplotlib and scikit-learn. Nothing here is random: a figure drawn twice is the same file.

    python scripts/figures/nn/n00_04_losses.py

The numbers printed on the figures are computed here from the same formulas as the lesson's programs; the checks at the bottom of each
function fail if they drift away from the values shown in the lesson's observed output.
"""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ml"))
import matplotlib.pyplot as plt
import style
from style import AMBER, AMBER_TEXT, INK, MUTED, RED, RULE, SUBTLE

MODULE = style.ROOT / "content/neural-networks/00-perceptrons-mlps-and-backpropagation/04-loss-functions-mse-bce-softmax-cross-entropy"
OUT = MODULE / "images"
style.setup()


def sigmoid(z):
    return 1.0 / (1.0 + np.exp(-z))


def stalled_gradient():
    z = np.linspace(-8, 8, 801)
    p = sigmoid(z)
    mse_loss, bce_loss = 0.5 * (p - 1) ** 2, -np.log(p)
    mse_grad, bce_grad = (p - 1) * p * (1 - p), p - 1
    fig = style.new_figure(7, 6.4)
    style.heading(fig, "Target 1: what each loss says about a wrong logit", "One sigmoid output p, loss and slope with respect to the logit z")
    top = fig.add_axes([0.12, 0.56, 0.84, 0.3])
    bottom = fig.add_axes([0.12, 0.09, 0.84, 0.36])
    for ax in (top, bottom):
        ax.grid(True)
        ax.set_axisbelow(True)
        ax.set_xlim(-8, 8)
    top.plot(z, bce_loss, color=AMBER_TEXT, lw=3)
    top.plot(z, mse_loss, color=INK, lw=3)
    top.set_ylim(-0.3, 8.6)
    top.set_ylabel("loss")
    top.set_xticklabels([])
    top.text(-7.7, 6.6, "cross-entropy: −ln p", color=AMBER_TEXT, fontsize=12, fontweight="bold")
    top.text(-0.6, 1.5, "MSE: ½(p − 1)²", color=INK, fontsize=12, fontweight="bold")
    top.annotate("never above 0.5", xy=(-7, 0.4975), xytext=(-5.7, 3.6), fontsize=12, color=INK, arrowprops={"arrowstyle": "-|>", "color": INK, "lw": 1.3, "shrinkB": 3})
    bottom.plot(z, bce_grad, color=AMBER_TEXT, lw=3)
    bottom.plot(z, mse_grad, color=INK, lw=3)
    bottom.set_ylim(-1.12, 0.12)
    bottom.set_ylabel("slope  ∂L/∂z")
    bottom.set_xlabel("logit z (the target is 1, so z below 0 is wrong)")
    z6 = -6.0
    p6 = float(sigmoid(z6))
    g_mse, g_bce = float((p6 - 1) * p6 * (1 - p6)), p6 - 1
    assert (round(g_mse, 5), round(g_bce, 5)) == (-0.00246, -0.99753)  # the "z = -6" row of the lesson's first program
    bottom.plot([z6], [g_bce], "o", color=AMBER_TEXT, markersize=9, markeredgecolor=style.PAPER, zorder=5)
    bottom.plot([z6], [g_mse], "o", color=INK, markersize=9, markeredgecolor=style.PAPER, zorder=5)
    bottom.annotate(f"z = −6: {g_bce:.4f}".replace("-", "−"), xy=(z6, g_bce), xytext=(-5.4, -0.82), fontsize=12, color=AMBER_TEXT, fontweight="bold", arrowprops={"arrowstyle": "-|>", "color": AMBER_TEXT, "lw": 1.3, "shrinkB": 6})
    bottom.annotate(f"z = −6: {g_mse:.4f}".replace("-", "−"), xy=(z6, g_mse), xytext=(-5.4, -0.34), fontsize=12, color=INK, fontweight="bold", arrowprops={"arrowstyle": "-|>", "color": INK, "lw": 1.3, "shrinkB": 6})
    style.save(fig, OUT / "stalled-gradient.svg", "A confident mistake: loss and slope of MSE and cross-entropy",
               "Two stacked charts of one sigmoid output whose target is 1, against the logit z from minus 8 to 8. Top: the cross-entropy loss grows as the logit gets "
               "more wrong, reaching 6.0 at z = -6, while the squared-error loss never rises above 0.5. Bottom: the slope of the cross-entropy loss with respect to z "
               "stays near -1 for every wrong logit, while the slope of the squared-error loss is -0.0025 at z = -6 and is largest in size near z = -0.7.")


def training_curves():
    from sklearn.datasets import load_breast_cancer
    from sklearn.linear_model import LogisticRegression
    from sklearn.preprocessing import StandardScaler

    data = load_breast_cancer()
    X = StandardScaler().fit_transform(data.data)
    y = data.target.astype(float)
    n = len(y)
    ref = LogisticRegression(max_iter=2000).fit(X, y)
    w0, b0 = -ref.coef_[0], -ref.intercept_[0]

    def train(loss, lr=0.5, epochs=3000):
        w, b, acc = w0.copy(), b0, []
        for _ in range(epochs + 1):
            p = 0.5 * (1.0 + np.tanh(0.5 * (X @ w + b)))
            acc.append(np.mean((p > 0.5) == (y == 1)))
            gz = (p - y) * p * (1 - p) if loss == "mse" else p - y
            w = w - lr * X.T @ (gz / n)
            b = b - lr * np.sum(gz / n)
        return np.array(acc)

    mse, bce = train("mse"), train("bce")
    first = lambda a: int(np.argmax(a >= 0.95))
    assert (first(bce), first(mse)) == (31, 439)  # the "wrong start (-1 x fitted)" rows of the lesson's workflow output
    fig = style.new_figure(7, 4.9)
    style.heading(fig, "One neuron, a start that is wrong on 98.8% of the tumours", "Breast cancer data, 569 tumours, 30 features, full-batch gradient descent")
    ax = fig.add_axes([0.12, 0.16, 0.84, 0.64])
    ax.grid(True)
    ax.set_axisbelow(True)
    steps = np.arange(len(mse))
    ax.plot(steps[1:], 100 * bce[1:], color=AMBER_TEXT, lw=3)
    ax.plot(steps[1:], 100 * mse[1:], color=INK, lw=3)
    ax.axhline(95, color=SUBTLE, lw=1.2, ls=(0, (5, 4)))
    ax.set_xscale("log")
    ax.set_xlim(1, 3000)
    ax.set_ylim(-3, 103)
    ax.set_xlabel("updates (log scale)")
    ax.set_ylabel("accuracy on the 569 tumours (%)")
    for curve, color, text, at in ((bce, AMBER_TEXT, "cross-entropy: 95%\nafter {k} updates", (5, 52)), (mse, INK, "MSE: 95%\nafter {k} updates", (4, 12))):
        k = first(curve)
        ax.plot([k], [95], "o", color=color, markersize=9, markeredgecolor=style.PAPER, zorder=5)
        ax.annotate(text.format(k=k), xy=(k, 95), xytext=at, fontsize=12, color=color, fontweight="bold", ha="left", va="bottom",
                    arrowprops={"arrowstyle": "-|>", "color": color, "lw": 1.3, "shrinkB": 6, "relpos": (0.5, 1.0)})
    style.save(fig, OUT / "bad-start-training.svg", "Training one neuron from a wrong start: cross-entropy against MSE",
               "Accuracy against the number of gradient-descent updates, on a log scale, for one sigmoid neuron on the 569 breast cancer tumours, started so that it is wrong on "
               "98.8 percent of them. With cross-entropy the accuracy passes 95 percent after 31 updates; with squared error it takes 439 updates.")


def float32_cliff():
    gaps = np.round(np.arange(0.0, 120.01, 0.1), 1)
    g32 = gaps.astype(np.float32)
    with np.errstate(all="ignore"):
        e = np.exp(g32)
        p0 = np.float32(1) / (np.float32(1) + e)  # logits [0, g], true class 0: softmax first ...
        naive = -np.log(p0)  # ... then the log
    stable = np.log1p(np.exp(-gaps)) + gaps  # ln(1 + e^g) = g + ln(1 + e^-g)
    cliff = float(gaps[np.argmax(~np.isfinite(naive))])
    assert cliff == 88.8  # float32 exp(88.8) is inf in the lesson's output
    fig = style.new_figure(7, 4.7)
    style.heading(fig, "The same loss, computed two ways in float32", "Logits [0, g], the true class is the first one, so the loss is about g")
    ax = fig.add_axes([0.12, 0.17, 0.84, 0.62])
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.plot(gaps, stable, color=AMBER_TEXT, lw=5, solid_capstyle="butt", label="log-sum-exp (stable)", zorder=2)
    finite = np.isfinite(naive)
    ax.plot(gaps[finite], naive[finite], color=INK, lw=2, ls=(0, (1, 2)), label="softmax, then log", zorder=3)
    ax.axvline(cliff, color=RED, lw=1.6)
    ax.set_xlim(0, 120)
    ax.set_ylim(0, 130)
    ax.set_xlabel("gap g between the distractor logit and the true logit")
    ax.set_ylabel("loss")
    ax.text(cliff - 2, 15, f"exp(g) overflows\nfrom g = {cliff:g}:\nthe loss is inf", color=RED, fontsize=12, fontweight="bold", ha="right")
    ax.legend(loc="upper left", frameon=False, fontsize=12)
    style.save(fig, OUT / "float32-cliff.svg", "Softmax then log against log-sum-exp in float32",
               "The loss of one sample whose true class has a logit g below the other logit, computed in float32. The log-sum-exp version is the straight line loss = g up to g = 120. "
               "The version that applies softmax first and then the logarithm agrees with it until g = 88.7, then returns infinity from g = 88.8 because exp(g) overflows.")


def smoothing():
    k, alpha = 10, 0.2
    hard = np.zeros(k)
    hard[0] = 1
    smooth = (1 - alpha) * hard + alpha / k
    assert math.isclose(smooth[0], 0.82) and math.isclose(smooth[1], 0.02)
    gap = math.log((k * (1 - alpha) + alpha) / alpha)
    assert round(gap, 5) == 3.71357  # the last line of the lesson's second program
    fig = style.new_figure(7, 4.4)
    style.heading(fig, "Label smoothing: ten classes, α = 0.2", "The target the loss pulls toward, and where the pull stops")
    ax = fig.add_axes([0.12, 0.17, 0.84, 0.6])
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    x = np.arange(k)
    ax.bar(x - 0.2, hard, width=0.4, color=RULE, edgecolor=SUBTLE, label="one-hot target")
    ax.bar(x + 0.2, smooth, width=0.4, color=AMBER, edgecolor=AMBER_TEXT, label="smoothed target")
    ax.set_xticks(x)
    ax.set_xticklabels([f"{j}" for j in range(k)])
    ax.set_xlabel("class (class 0 is the true one)")
    ax.set_ylabel("target probability")
    ax.set_ylim(0, 1.12)
    ax.text(1.4, 0.55, f"0.82 for the true class,\n0.02 for each of the nine others.\nThe gradient is zero when the true\nlogit is ln(41) = {gap:.5f} above\nthe others, not infinitely far.", fontsize=12, color=INK, va="center")
    ax.legend(loc="upper right", frameon=False, fontsize=12, bbox_to_anchor=(1.0, 1.02))
    style.save(fig, OUT / "label-smoothing-targets.svg", "A one-hot target against a label-smoothed target",
               "Bar chart for ten classes with label smoothing alpha = 0.2. The one-hot target is 1 for class 0 and 0 elsewhere; the smoothed target is 0.82 for class 0 and 0.02 for each other class. "
               "The cross-entropy gradient is zero when the true logit is ln(41), about 3.71357, above the others.")


if __name__ == "__main__":
    stalled_gradient()
    training_curves()
    float32_cliff()
    smoothing()
