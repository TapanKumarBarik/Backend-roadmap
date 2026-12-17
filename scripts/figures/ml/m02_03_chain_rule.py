"""Figures of content/ml/02-math-for-machine-learning/03-derivatives-partial-derivatives-and-chain-rule.

Needs numpy, scipy, matplotlib and scikit-learn. The numbers written on the pictures are read from the captured output of the lesson's programs:

    python scripts/figures/ml/m02_03_chain_rule.py p1_ladder.out.txt w1_gradcheck.out.txt
"""
import re
import sys
from pathlib import Path

import numpy as np
from scipy.special import expit

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from sklearn.datasets import load_breast_cancer
from style import AMBER, INK, MUTED, RED

OUT = style.ROOT / "content/ml/02-math-for-machine-learning/03-derivatives-partial-derivatives-and-chain-rule/images"
style.setup()
BLUE = "#2b5f8a"


def step_size(p1):
    text = Path(p1).read_text(encoding="utf-8")
    rows = re.findall(r"^1e-(\d+)\s+([\d.e+-]+)\s+([\d.e+-]+)$", text, flags=re.M)
    assert len(rows) == 10
    h = np.array([10.0 ** -int(r[0]) for r in rows])
    fwd = np.array([float(r[1]) for r in rows])
    ctr = np.array([float(r[2]) for r in rows])
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "How big a step for a finite difference?", "Error of the slope of the loss of one tumour, against the exact chain rule")
    ax = fig.add_axes([0.13, 0.3, 0.82, 0.47])
    ax.loglog(h, fwd, color=RED, marker="o", linewidth=2, markersize=6, label="forward difference")
    ax.loglog(h, ctr, color=BLUE, marker="s", linewidth=2, markersize=6, label="central difference")
    ax.invert_xaxis()
    ax.set_xlabel("step h (larger on the left)")
    ax.set_ylabel("absolute error")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", frameon=False, fontsize=12, ncol=2, bbox_to_anchor=(0.5, 1.2))
    best = int(ctr.argmin())
    ax.annotate(f"{ctr[best]:.0e} at h = {h[best]:.0e}", (h[best], ctr[best]), textcoords="offset points", xytext=(10, 16), fontsize=12, color=BLUE, ha="left", arrowprops=dict(arrowstyle="-", color=BLUE, lw=1))
    ax.set_ylim(1e-13, 1e-1)
    fig.text(0.04, 0.115, "Truncation error falls with h, rounding error rises as h shrinks: the central", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "difference is best near h = 1e-5 and gets worse after that.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "step-size-error.svg", "Error of forward and central differences against the step size",
               f"Log-log plot over ten step sizes from 1e-1 to 1e-14. The forward difference error falls from {fwd[0]:.1e} to {fwd[:5].min():.1e} and then rises to {fwd[-1]:.1e}; the central difference error falls from {ctr[0]:.1e} to a minimum of {ctr[best]:.1e} at h = {h[best]:.0e} and rises to {ctr[-1]:.1e}.")


def cost(p1):
    text = Path(p1).read_text(encoding="utf-8")
    rows = re.findall(r"^\s*(\d+)\s+(\d+)\s+(\d+)$", text.split("the slow way")[1].split("one change")[0], flags=re.M)
    d, cd, bw = (np.array([int(r[k]) for r in rows]) for k in range(3))
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "What a gradient costs as the chain gets longer", "Multiplications to get the slope of every weight of a chain of d layers")
    ax = fig.add_axes([0.13, 0.28, 0.82, 0.49])
    ax.loglog(d, cd, color=RED, marker="o", linewidth=2, markersize=7, label="central differences (2 per weight)")
    ax.loglog(d, bw, color=BLUE, marker="s", linewidth=2, markersize=7, label="one forward and one backward pass")
    ax.annotate(f"{cd[-1]:,}", (d[-1], cd[-1]), textcoords="offset points", xytext=(-6, 8), fontsize=12, color=RED, ha="right")
    ax.annotate(f"{bw[-1]:,}", (d[-1], bw[-1]), textcoords="offset points", xytext=(-6, -20), fontsize=12, color=BLUE, ha="right")
    ax.set_xlabel("layers d (one weight each)")
    ax.set_ylabel("multiplications")
    ax.set_xticks(d)
    ax.set_xticklabels([str(v) for v in d])
    ax.minorticks_off()
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", frameon=False, fontsize=12, bbox_to_anchor=(0.5, 1.24))
    fig.text(0.04, 0.115, "Central differences grow with the square of d, the backward pass with d:", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, f"at d = {d[-1]} that is {cd[-1] // bw[-1]} times more work.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "cost-of-gradients.svg", "Multiplications needed by finite differences and by a backward pass against chain length",
               "Log-log plot at chain lengths " + ", ".join(map(str, d)) + ". Central differences need " + ", ".join(f"{v:,}" for v in cd) + " multiplications; one backward pass needs " + ", ".join(f"{v:,}" for v in bw) + ".")


def data():
    X, t = load_breast_cancer(return_X_y=True)
    y = (t == 0).astype(float)
    X = (X - X.mean(0)) / X.std(0)
    return X, y


def agreement(w1):
    text = Path(w1).read_text(encoding="utf-8")
    (e_ok,) = re.search(r"largest relative error: ([\d.e+-]+) ", text).groups()
    (e_bad,) = re.search(r"sign flipped: largest relative error ([\d.]+)", text).groups()
    X, y = data()
    n, d = X.shape
    rng = np.random.default_rng(0)
    theta = rng.normal(0, 0.3, d + 1)

    def loss(th):
        z = X @ th[:d] + th[d]
        return float(np.mean(np.logaddexp(0, z) - y * z))

    p = expit(X @ theta[:d] + theta[d])
    r = p - y
    g = np.append(X.T @ r / n, r.mean())
    gn = np.zeros(d + 1)
    for i in range(d + 1):
        up, dn = theta.copy(), theta.copy()
        up[i] += 1e-5
        dn[i] -= 1e-5
        gn[i] = (loss(up) - loss(dn)) / 2e-5
    fig = style.new_figure(7.4, 5.2)
    style.heading(fig, "A gradient check on 31 parameters", "Real tumours, logistic regression: hand-written gradient against central differences")
    ax = fig.add_axes([0.13, 0.3, 0.82, 0.48])
    lim = 1.05 * max(abs(gn).max(), abs(g).max())
    ax.plot([-lim, lim], [-lim, lim], color=MUTED, linewidth=1.2, linestyle=(0, (4, 3)), zorder=1)
    ax.scatter(gn, -g, s=46, color=RED, zorder=3, label=f"sign flipped (relative error {e_bad})")
    ax.scatter(gn, g, s=46, color=BLUE, zorder=4, label=f"correct (relative error {e_ok})")
    ax.set_xlim(-lim, lim)
    ax.set_ylim(-lim, lim)
    ax.set_xlabel("central difference, dL/dtheta")
    ax.set_ylabel("hand-written gradient")
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", frameon=False, fontsize=12, bbox_to_anchor=(0.5, 1.2))
    fig.text(0.04, 0.115, "Both gradients are finite, the right length and non-zero, and have the same norm;", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "only the comparison with the dashed diagonal shows the flipped one is wrong.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "gradient-agreement.svg", "Hand-written gradient against central differences for a correct and a sign-flipped implementation",
               f"Scatter of 31 gradient components. The correct gradient lies on the diagonal (largest relative error {e_ok}); the sign-flipped gradient lies on the mirror line through the origin (largest relative error {e_bad}).")
    return X, y


def bug_curves(w1):
    text = Path(w1).read_text(encoding="utf-8")
    ok = re.search(r"correct: loss at step 0, 10, 50 = ([\d.]+), ([\d.]+), ([\d.]+)", text).groups()
    bad = re.search(r"sign flipped: loss at step 0, 10, 50 = ([\d.]+), ([\d.]+), ([\d.]+)", text).groups()
    X, y = data()
    n, d = X.shape

    def run(flip):
        th = np.zeros(d + 1)
        out = []
        for _ in range(51):
            z = X @ th[:d] + th[d]
            out.append(float(np.mean(np.logaddexp(0, z) - y * z)))
            r = (y - expit(z)) if flip else (expit(z) - y)
            th = th - 0.5 * np.append(X.T @ r / n, r.mean())
        return np.array(out)

    good, flipped = run(False), run(True)
    assert abs(good[50] - float(ok[2])) < 5e-5 and abs(flipped[50] - float(bad[2])) < 5e-2
    fig = style.new_figure(7.4, 4.9)
    style.heading(fig, "What a flipped sign does to training", "Gradient descent, step 0.5, from zero weights, 569 tumours")
    ax = fig.add_axes([0.12, 0.29, 0.83, 0.48])
    steps = np.arange(51)
    ax.plot(steps, flipped, color=RED, linewidth=2.4, label="sign flipped")
    ax.plot(steps, good, color=BLUE, linewidth=2.4, label="correct")
    ax.annotate(f"{flipped[50]:.1f}", (50, flipped[50]), textcoords="offset points", xytext=(-4, -18), fontsize=12, color=RED, ha="right")
    ax.annotate(f"{good[50]:.3f}", (50, good[50]), textcoords="offset points", xytext=(-4, 10), fontsize=12, color=BLUE, ha="right")
    ax.set_xlabel("gradient descent step")
    ax.set_ylabel("mean log loss")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="center right", frameon=False, fontsize=12, bbox_to_anchor=(1.0, 0.5))
    fig.text(0.04, 0.115, "The wrong sign climbs the loss instead of descending it, and the loss", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "keeps growing with every step: nothing crashes.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "flipped-sign-training.svg", "Training loss with the correct gradient and with its sign flipped",
               f"Two lines over 50 steps. With the correct gradient the loss falls from {good[0]:.3f} to {good[10]:.3f} at step 10 and {good[50]:.3f} at step 50. With the sign flipped it rises to {flipped[10]:.1f} at step 10 and {flipped[50]:.1f} at step 50.")


if __name__ == "__main__":
    p1, w1 = sys.argv[1:3]
    step_size(p1)
    cost(p1)
    agreement(w1)
    bug_curves(w1)
