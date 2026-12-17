"""Figures of content/ml/03-linear-models-and-svm/04-logistic-regression-and-odds-ratios.

Needs numpy, matplotlib, scikit-learn and statsmodels. The data are the 23 shuttle flights before the Challenger accident (UCI, scripts/figures/ml/m03_data.py) and the 100
setosa and versicolor irises of scikit-learn. Every number in a picture is computed here with the same calls as the lesson's programs and workflows.
"""
import sys
import warnings
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import statsmodels.api as sm
import style
from m03_data import challenger
from sklearn.datasets import load_iris
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, SUBTLE

warnings.filterwarnings("ignore")
OUT = style.ROOT / "content/ml/03-linear-models-and-svm/04-logistic-regression-and-odds-ratios/images"
style.setup()
BLUE = "#2b5f8a"
TEAL = "#1d7f72"

flights = challenger()
temp = np.array([t for t, _ in flights], float)
y = np.array([1.0 if k else 0.0 for _, k in flights])
sigmoid = lambda z: 1 / (1 + np.exp(-z))


# ---- figure 1: the fit, against a straight line -----------------------------------------------------------------------------------------------------------------
def fit_picture():
    X = sm.add_constant(temp)
    logit = sm.Logit(y, X).fit(disp=0)
    line = sm.OLS(y, X).fit()
    g = np.linspace(28, 85, 300)
    G = sm.add_constant(g)
    eta = G @ logit.params
    se = np.sqrt(np.einsum("ij,jk,ik->i", G, logit.cov_params(), G))
    fig = style.new_figure(7.4, 5.2)
    style.heading(fig, "Seven of 23 flights had a ring in distress", "Shaded: colder than any flight in the data")
    ax = fig.add_axes([0.1, 0.14, 0.86, 0.68])
    ax.axvspan(28, temp.min(), color=AMBER, alpha=0.14, zorder=0)
    ax.fill_between(g, sigmoid(eta - 1.96 * se), sigmoid(eta + 1.96 * se), color=TEAL, alpha=0.15, lw=0)
    ax.plot(g, sigmoid(eta), color=TEAL, lw=2.6, label="logistic regression (95% band)")
    ax.plot(g, line.predict(G), color=RED, lw=2.0, ls=(0, (6, 4)), label="straight line fitted to 0 and 1")
    ax.axhline(0, color=CARD_EDGE, lw=1.2)
    ax.axhline(1, color=CARD_EDGE, lw=1.2)
    for yy in (0.0, 1.0):
        vals, counts = np.unique(temp[y == yy], return_counts=True)
        for v, c in zip(vals, counts):
            for k in range(c):
                ax.plot(v, yy + (k + 0.5) * 0.045 * (1 if yy == 0 else -1), "o", color=INK, ms=7, mfc="none" if yy == 0 else INK, mew=1.4)
    ax.plot([31], [float(sigmoid(logit.params @ [1, 31]))], marker="*", color=TEAL, ms=15, mec=PAPER)
    ax.annotate("31 F: 0.9996, far outside\nthe data", xy=(31, 0.97), xytext=(33, 0.55), fontsize=11, color=TEAL, arrowprops={"arrowstyle": "-", "color": TEAL, "lw": 1.0})
    ax.set_ylim(-0.22, 1.2)
    ax.set_xlim(28, 85)
    ax.set_yticks([0, 0.25, 0.5, 0.75, 1])
    ax.set_xlabel("launch temperature, degrees Fahrenheit")
    ax.set_ylabel("probability of distress")
    ax.legend(loc="upper right", frameon=False, fontsize=11)
    ax.grid(True, axis="y")
    style.save(fig, OUT / "logit-challenger-fit.svg", "Logistic regression and a straight line fitted to the shuttle O-ring data",
               "Launch temperature on the horizontal axis against whether any O-ring had thermal distress, for 23 flights shown as dots at 0 and 1. The logistic curve falls from near 1 at "
               "53 degrees to near 0 at 81 degrees and stays between 0 and 1; a straight line fitted to the same zeros and ones goes below 0 above about 77 degrees and above 1 below "
               "about 32 degrees. The region colder than 53 degrees, where no flight had been, is shaded, and the logistic curve there is almost 1 with a wide band.")
    return logit.params


# ---- figure 2: the loss surface and two ways down it ----------------------------------------------------------------------------------------------------------
def walk():
    x = (temp - 70) / 10

    def parts(b, w):
        p = sigmoid(b + w * x)
        loss = -np.mean(np.where(y == 1, np.log(p), np.log(1 - p)))
        g = np.array([np.mean(p - y), np.mean((p - y) * x)])
        s = p * (1 - p)
        H = np.array([[np.mean(s), np.mean(s * x)], [np.mean(s * x), np.mean(s * x * x)]])
        return loss, g, H

    theta, newton = np.zeros(2), [np.zeros(2)]
    for _ in range(8):
        _, g, H = parts(*theta)
        theta = theta - np.linalg.solve(H, g)
        newton.append(theta.copy())
    best = theta
    lam = np.linalg.eigvalsh(parts(*best)[2])[-1]
    gd, th = [np.zeros(2)], np.zeros(2)
    for _ in range(60):
        th = th - (1 / lam) * parts(*th)[1]
        gd.append(th.copy())
    bb, ww = np.meshgrid(np.linspace(-2.2, 0.9, 200), np.linspace(-3.6, 0.9, 200))
    z = np.array([[parts(b, w)[0] for b in bb[0]] for w in ww[:, 0]])
    fig = style.new_figure(7.4, 5.2)
    style.heading(fig, "Two ways down the same bowl", "Mean log-loss of the shuttle model against its two weights")
    ax = fig.add_axes([0.1, 0.14, 0.86, 0.68])
    ax.contour(bb, ww, z, levels=[0.45, 0.48, 0.52, 0.58, 0.66, 0.8, 1.0, 1.3], colors=[SUBTLE], linewidths=1.2)
    N, Gd = np.array(newton), np.array(gd)
    ax.plot(Gd[:19, 0], Gd[:19, 1], "-o", color=AMBER_TEXT, lw=1.6, ms=3.5, label="gradient descent, step 1/λmax (18 steps)")
    ax.plot(N[:6, 0], N[:6, 1], "-o", color=TEAL, lw=2.4, ms=6, label="Newton's method (5 steps)")
    ax.plot(*N[0], "o", ms=10, mfc=PAPER, mec=INK, mew=2.2, zorder=5)
    ax.plot(*best, marker="X", ms=12, color=RED, mec=PAPER, zorder=6)
    ax.annotate("start (0, 0)", xy=N[0], xytext=(-1.6, 0.35), fontsize=11, color=MUTED, arrowprops={"arrowstyle": "-", "color": MUTED, "lw": 1.0})
    ax.set_xlabel("b, log-odds at 70 F")
    ax.set_ylabel("w, change in log-odds per 10 F")
    ax.set_xlim(-2.2, 0.9)
    ax.set_ylim(-3.6, 0.9)
    ax.legend(loc="lower right", frameon=False, fontsize=11)
    style.save(fig, OUT / "logit-newton-vs-gradient.svg", "Newton's method and gradient descent on the shuttle model's log-loss",
               "Contours of the mean log-loss against the intercept b, the log-odds at 70 F, and the slope w per 10 F, with the minimum marked at about b = -1.21, w = -2.32. A "
               "teal path of Newton's method reaches the minimum in about five steps; an amber path of plain gradient descent with the safe step takes about eighteen steps to get "
               "as close and creeps along the valley floor.")
    return N, Gd


# ---- figure 3: odds ratio against risk ratio -----------------------------------------------------------------------------------------------------------------------
def odds_vs_risk():
    p0 = np.linspace(0.001, 0.999, 400)
    fig = style.new_figure(7.6, 4.8)
    style.heading(fig, "The odds double; the probability does not", "New probability and risk ratio when the odds are multiplied by 2 or by 10.19")
    a1 = fig.add_axes([0.085, 0.14, 0.4, 0.66])
    a2 = fig.add_axes([0.58, 0.14, 0.4, 0.66])
    for orr, colour in ((2.0, BLUE), (10.19, TEAL)):
        odds = p0 / (1 - p0) * orr
        p1 = odds / (1 + odds)
        a1.plot(p0, p1, color=colour, lw=2.4, label=f"odds × {orr:g}")
        a2.plot(p0, p1 / p0, color=colour, lw=2.4, label=f"odds × {orr:g}")
    a1.plot([0, 1], [0, 1], color=SUBTLE, lw=1.2, ls=(0, (4, 4)))
    a1.set_xlabel("probability before")
    a1.set_ylabel("probability after")
    a1.legend(loc="lower right", frameon=False, fontsize=11)
    a2.set_yscale("log")
    a2.set_ylim(1, 12)
    a2.set_yticks([1, 2, 5, 10])
    a2.set_yticklabels(["1", "2", "5", "10"])
    a2.minorticks_off()
    a2.set_xlabel("probability before")
    a2.set_ylabel("risk ratio (after / before)")
    for ax in (a1, a2):
        ax.grid(True, axis="y")
    style.save(fig, OUT / "logit-odds-vs-risk.svg", "What an odds ratio does to a probability",
               "Left: the probability after the odds are multiplied by 2 or by 10.19, against the probability before, drawn above the diagonal. Right: the risk ratio, new probability over "
               "old, against the old probability on a log axis. At small starting probabilities the risk ratio is nearly equal to the odds ratio, 2 and 10; it falls towards 1 as the "
               "starting probability approaches 1, and at a starting probability of 0.5 it is 1.33 and 1.82.")


# ---- figure 4: perfect separation ----------------------------------------------------------------------------------------------------------------------------------
def separation():
    iris = load_iris()
    mask = iris.target < 2
    petal, yy = iris.data[mask, 2], iris.target[mask]
    s = np.linspace(0.05, 40, 400)
    sign = np.where(yy == 1, 1.0, -1.0)
    n = len(yy)

    def loss(slope, alpha):
        z = slope * (petal - 2.45)
        return float(np.mean(np.log1p(np.exp(-sign * z))) + 0.5 * alpha * slope**2 / n)

    fig = style.new_figure(7.4, 4.9)
    style.heading(fig, "Classes that a line separates: no best weight", "Setosa against versicolor; threshold fixed at 2.45 cm")
    ax = fig.add_axes([0.12, 0.14, 0.84, 0.68])
    curves = [(0, TEAL, "no penalty: the loss keeps falling"), (1e-2, AMBER_TEXT, "penalty α = 0.01"), (1.0, RED, "penalty α = 1")]
    for alpha, colour, label in curves:
        vals = np.array([loss(v, alpha) for v in s])
        ax.plot(s, vals, color=colour, lw=2.4, label=label)
        if alpha:
            k = int(np.argmin(vals))
            ax.plot(s[k], vals[k], "o", color=colour, ms=9, mec=PAPER, mew=1.5, zorder=5)
            ax.annotate(f"minimum at {s[k]:.1f}", xy=(s[k], vals[k]), xytext=(s[k] + 2.5, vals[k] * 2.5), fontsize=11, color=colour, arrowprops={"arrowstyle": "-", "color": colour, "lw": 1.0})
    ax.set_yscale("log")
    ax.set_ylim(1e-9, 1.2)
    ax.set_xlabel("slope of the log-odds per cm of petal length")
    ax.set_ylabel("mean log-loss + penalty")
    ax.grid(True, axis="y")
    ax.legend(loc="center right", frameon=False, fontsize=11)
    style.save(fig, OUT / "logit-separation.svg", "Log-loss against the weight when the classes are separable",
               "The mean log-loss of a logistic model for setosa against versicolor, as a function of the slope on petal length with the threshold fixed in the gap between the classes, on a "
               "log axis. With no penalty the curve falls for ever as the slope grows, so there is no best weight. With a penalty of 0.01 or 1 on the squared weight the curve turns "
               "up again and has a minimum, at a slope near 7 and near 3.")


if __name__ == "__main__":
    print("fit:", fit_picture())
    N, G = walk()
    print("newton:", np.round(N[-1], 4))
    odds_vs_risk()
    separation()
