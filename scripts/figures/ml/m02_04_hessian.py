"""Figures of content/ml/02-math-for-machine-learning/04-gradients-jacobians-and-hessians.

Needs numpy and matplotlib. The numbers written on the pictures are read from the captured output of the lesson's programs:

    python scripts/figures/ml/m02_04_hessian.py p1_ladder.out.txt w2_scale_hessian.out.txt old_rosen.out.txt
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from style import AMBER, INK, MUTED, RED

OUT = style.ROOT / "content/ml/02-math-for-machine-learning/04-gradients-jacobians-and-hessians/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"

# the four tumours of the Build It Up, standardised and rounded to one decimal
X = np.array([(1.1, 1.3), (-0.2, -0.2), (-1.4, -1.4), (-0.7, -0.5)])
Y = np.array([1.0, -0.3, -1.2, -0.6])


def steps_by_step(p1):
    text = Path(p1).read_text(encoding="utf-8")
    limit = float(re.search(r"stable only for a step below 2 / [\d.]+ = ([\d.]+)", text).group(1))
    rows = re.findall(r"^\s+([\d.]+)\s+(diverged at step (\d+)|loss within 1e-6 of the minimum after (\d+) steps|still [\d.e-]+ above the minimum)$", text, flags=re.M)
    assert len(rows) == 6
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "Steps to converge against the step size", "Four tumours, two features, loss within 1e-6 of its minimum (at most 20,000 steps)")
    ax = fig.add_axes([0.12, 0.3, 0.83, 0.47])
    for eta, _, div, ok in rows:
        eta = float(eta)
        if ok:
            ax.scatter([eta], [int(ok)], s=70, color=BLUE, zorder=4)
            ax.annotate(f"{int(ok):,}", (eta, int(ok)), textcoords="offset points", xytext=(0, 10), ha="center", fontsize=12, color=INK)
        elif div:
            ax.scatter([eta], [20000], s=90, marker="x", color=RED, linewidths=2.5, zorder=4)
            left = eta < 1.1
            ax.annotate(f"diverged at\nstep {div}", (eta, 20000), textcoords="offset points", xytext=((-12, -30) if left else (12, 12)), ha=("right" if left else "left"), va="top", fontsize=12, color=RED)
        else:
            ax.scatter([eta], [20000], s=70, marker="^", color=AMBER, zorder=4)
            ax.annotate("not there after\n20,000", (eta, 20000), textcoords="offset points", xytext=(8, -4), ha="left", va="top", fontsize=12, color=INK)
    ax.axvline(limit, color=RED, linewidth=1.6, linestyle=(0, (4, 3)))
    ax.text(limit * 0.96, 120, f"limit 2/λmax = {limit:.3f}", color=RED, fontsize=12, ha="right")
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_ylim(100, 40000)
    ax.set_xlim(0.006, 4.5)
    ax.set_xlabel("step size (log scale)")
    ax.set_ylabel("steps (log scale)")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    fig.text(0.04, 0.115, "Above the limit the run diverges (1.06 only after 996 steps: its error grows", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "by only 1.5% a step); below it, smaller steps are slower.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "steps-by-step-size.svg", "Steps for gradient descent to converge against the step size, with the stable limit",
               "Log-log chart. Steps of 1.20 and 1.06 diverge (at steps " + ", ".join(r[2] for r in rows if r[2]) + "); 1.00, 0.50 and 0.10 converge after "
               + ", ".join(f"{int(r[3]):,}" for r in rows if r[3]) + f" steps; 0.01 has not converged after 20,000. The stable limit 2 over the largest eigenvalue is {limit:.3f}.")


def valley_path(p1):
    text = Path(p1).read_text(encoding="utf-8")
    ws = tuple(float(v) for v in re.search(r"minimum at w = \(([-\d.]+), ([-\d.]+)\)", text).groups())
    n = len(Y)
    H = X.T @ X / n
    loss = lambda w: np.mean((X @ w - Y) ** 2) / 2
    star = np.array(ws)
    f0 = loss(star)
    g = np.linspace(-0.4, 1.6, 300)
    h = np.linspace(-0.9, 0.9, 300)
    W1, W2 = np.meshgrid(g, h)
    Z = np.array([[loss(np.array([a, b])) - f0 for a in g] for b in h])
    pts = [np.zeros(2)]
    for _ in range(14):
        w = pts[-1]
        pts.append(w - 1.0 * (X.T @ (X @ w - Y) / n))
    pts = np.array(pts)
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "A narrow valley: zigzag against one straight step", "Level sets of the four-tumour loss, standardised features")
    ax = fig.add_axes([0.11, 0.3, 0.84, 0.47])
    ax.contour(W1, W2, Z, levels=np.logspace(-3.5, 0.2, 9), colors=GREY, linewidths=1.2)
    ax.plot(pts[:, 0], pts[:, 1], color=BLUE, marker="o", markersize=3.5, linewidth=1.4, label="gradient descent, step 1.0 (first 14 steps)", zorder=3)
    ax.annotate("", xy=star, xytext=(0, 0), arrowprops=dict(arrowstyle="->", color=RED, lw=2), zorder=5)
    ax.scatter([star[0]], [star[1]], marker="*", s=170, color=AMBER, edgecolor=INK, zorder=6, label="minimum (also one Newton step)")
    ax.set_xlabel("weight on mean radius")
    ax.set_ylabel("weight on mean perimeter")
    ax.set_xlim(-0.4, 1.6)
    ax.set_ylim(-0.9, 0.9)
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", frameon=False, fontsize=12, bbox_to_anchor=(0.5, 1.25))
    fig.text(0.04, 0.115, "The valley is long and thin because radius and perimeter move together:", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "eigenvalues of the Hessian 0.0095 and 1.9005, condition number 200.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "valley-path.svg", "Level sets of a narrow valley with the path of gradient descent and the Newton step",
               f"Level sets of the least-squares loss on four tumours, elongated along a diagonal. Gradient descent from the origin with step 1.0 moves along the valley floor slowly; the minimum is at w = ({star[0]:.3f}, {star[1]:.3f}), which one Newton step reaches directly.")


def scaling(p1, w2):
    t1 = Path(p1).read_text(encoding="utf-8")
    t2 = Path(w2).read_text(encoding="utf-8")
    k4_std = float(re.search(r"condition number (\d+)\n", t1).group(1))
    k4_raw = float(re.search(r"condition number ([\d,]+), stable step", t1).group(1).replace(",", ""))
    r = re.search(r"raw units   :.*condition number ([\d.e+]+),", t2).group(1)
    s = re.search(r"standardised:.*condition number ([\d.e+]+),", t2).group(1)
    k30_raw, k30_std = float(r), float(s)
    fig = style.new_figure(7.4, 4.9)
    style.heading(fig, "Units set the curvature", "Condition number of the Hessian, raw units against standardised features")
    ax = fig.add_axes([0.13, 0.29, 0.82, 0.48])
    labels = ["four tumours,\n2 features", "569 tumours,\nlogistic, 31 params"]
    x = np.arange(2)
    raws, stds = [k4_raw, k30_raw], [k4_std, k30_std]
    ax.bar(x - 0.19, raws, width=0.36, color=RED, zorder=3, label="raw units")
    ax.bar(x + 0.19, stds, width=0.36, color=BLUE, zorder=3, label="standardised")
    for xi, v in zip(np.r_[x - 0.19, x + 0.19], raws + stds):
        ax.text(xi, v * 1.4, f"{v:.1e}" if v >= 1e4 else f"{v:.0f}", ha="center", va="bottom", fontsize=12, color=INK)
    ax.set_yscale("log")
    ax.set_ylim(10, 2e14)
    ax.set_xticks(x)
    ax.set_xticklabels(labels)
    ax.set_ylabel("condition number (log scale)")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", frameon=False, fontsize=12, ncol=2, bbox_to_anchor=(0.5, 1.2))
    fig.text(0.04, 0.115, "Standardising removes the units; what is left is correlation between the", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "features (radius with perimeter), which scaling cannot remove.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "condition-by-scaling.svg", "Condition number of the Hessian in raw units and after standardising, for two real problems",
               f"Grouped bars on a log axis. Four tumours with two features: {k4_raw:,.0f} in raw units, {k4_std:.0f} standardised. 569 tumours, logistic regression with 31 parameters, at zero weights: {k30_raw:.1e} raw, {k30_std:.1e} standardised.")


def rosenbrock(p_old):
    text = Path(p_old).read_text(encoding="utf-8")
    pts = [(1, 1, "minimum"), (0, 0, "valley floor"), (0, 0.1, "saddle"), (-1, 1, "valley wall")]
    eig = re.findall(r"Eigenvalues\s+: \[([-\d.e+]+), ([-\d.e+]+)\]", text)
    assert len(eig) == 4
    xs = np.linspace(-1.6, 1.6, 400)
    ys = np.linspace(-0.6, 2.2, 400)
    XX, YY = np.meshgrid(xs, ys)
    Z = (1 - XX) ** 2 + 100 * (YY - XX ** 2) ** 2
    fig = style.new_figure(7.4, 5.4)
    style.heading(fig, "Rosenbrock's valley and four places in it", "f(x, y) = (1 - x)^2 + 100 (y - x^2)^2, curvature measured by the lesson's program")
    ax = fig.add_axes([0.11, 0.27, 0.84, 0.5])
    ax.contour(XX, YY, Z, levels=np.logspace(-1, 3.6, 12), colors=GREY, linewidths=1.1)
    offsets = {"minimum": (-14, 46, "right"), "valley floor": (60, -38, "left"), "saddle": (-24, -40, "right"), "valley wall": (14, 30, "left")}
    for (x, y, name), (l1, l2) in zip(pts, eig):
        colour = RED if float(l1) < 0 else BLUE
        ax.scatter([x], [y], s=70, color=colour, zorder=4)
        dx, dy, ha = offsets[name]
        ax.annotate(f"{name} ({x:g}, {y:g})\nλ = {float(l1):.4g}, {float(l2):.5g}", (x, y), textcoords="offset points", xytext=(dx, dy), fontsize=12, color=INK, ha=ha,
                    arrowprops=dict(arrowstyle="-", color=MUTED, lw=1))
    ax.set_xlim(-1.6, 1.6)
    ax.set_ylim(-0.6, 2.2)
    ax.set_xlabel("x")
    ax.set_ylabel("y")
    ax.grid(True)
    ax.set_axisbelow(True)
    fig.text(0.04, 0.115, "Blue: both eigenvalues positive. Red: one negative, so the Hessian is indefinite", fontsize=12, color=MUTED)
    fig.text(0.04, 0.065, "and the point is a saddle. The minimum has condition number 2,508.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "rosenbrock-valley.svg", "Contours of the Rosenbrock function with the eigenvalues of the Hessian at four points",
               "Level sets of the curved valley of the Rosenbrock function. Eigenvalues of the Hessian: " + "; ".join(f"({x:g}, {y:g}) {name}: {float(a):.4g} and {float(b):.5g}" for (x, y, name), (a, b) in zip(pts, eig)) + ".")


if __name__ == "__main__":
    p1, w2, old = sys.argv[1:4]
    steps_by_step(p1)
    valley_path(p1)
    scaling(p1, w2)
    rosenbrock(old)
