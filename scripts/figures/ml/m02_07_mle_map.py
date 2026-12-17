"""Figures of content/ml/02-math-for-machine-learning/07-maximum-likelihood-and-map-estimation.

Needs numpy and matplotlib. Numbers on the pictures are read from the captured output of the lesson's programs:

    python scripts/figures/ml/m02_07_mle_map.py p1_ladder.out.txt w2_logit.out.txt w3_separation.out.txt w5_collinear.out.txt
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from style import AMBER, INK, MUTED, RED

OUT = style.ROOT / "content/ml/02-math-for-machine-learning/07-maximum-likelihood-and-map-estimation/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"
SUBTLE_GREY = "#8a9099"
FLIGHTS = [(66, 0), (70, 1), (69, 0), (68, 0), (67, 0), (72, 0), (73, 0), (70, 0), (57, 1), (63, 1), (70, 1), (78, 0),
           (67, 0), (53, 2), (67, 0), (75, 0), (70, 0), (81, 0), (76, 0), (79, 0), (75, 2), (76, 0), (58, 1)]


def need(text, pattern):
    m = re.search(pattern, text)
    if not m:
        raise SystemExit(f"not found in the captured output: {pattern}")
    return m.groups()


def curves(p1):
    t = Path(p1).read_text(encoding="utf-8")
    k, n = (int(v) for v in need(t, r"below 65 F: (\d+) of (\d+) flights"))
    mode, mean = (float(v) for v in need(t, r"Beta\( 2, 2\)\s+[\d.]+\s+([\d.]+)\s+([\d.]+)"))
    th = np.linspace(0.001, 0.999, 500)
    lik = th ** k * (1 - th) ** (n - k)
    prior = th * (1 - th)
    post = th ** (k + 1) * (1 - th) ** (n - k + 1)
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "Likelihood, prior and posterior for 4 cold flights out of 4", "Each curve is scaled to a peak of 1; Beta(2, 2) prior")
    ax = fig.add_axes([0.1, 0.3, 0.86, 0.46])
    ax.plot(th, lik / lik.max(), color=BLUE, linewidth=2.4, label="likelihood")
    ax.plot(th, prior / prior.max(), color=SUBTLE_GREY, linewidth=2.0, linestyle=(0, (4, 3)), label="prior Beta(2, 2)")
    ax.plot(th, post / post.max(), color=RED, linewidth=2.4, label="posterior (likelihood x prior)")
    ax.axvline(1.0, color=BLUE, linewidth=1.2, linestyle=":")
    ax.scatter([1.0], [1.0], color=BLUE, s=40, zorder=5)
    ax.scatter([mode], [1.0], color=RED, s=40, zorder=5)
    ax.annotate(f"MLE {k / n:.3f}", (1.0, 1.0), textcoords="offset points", xytext=(-8, 8), ha="right", fontsize=12, color=BLUE)
    ax.annotate(f"MAP {mode:.3f}", (mode, 1.0), textcoords="offset points", xytext=(-6, 8), ha="right", fontsize=12, color=RED)
    ax.set_xlim(0, 1.02)
    ax.set_ylim(0, 1.25)
    ax.set_xlabel("probability that a flight below 65 F has O-ring distress")
    ax.set_ylabel("relative height")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper left", frameon=False, fontsize=12)
    fig.text(0.04, 0.12, "Four of four gives a likelihood that rises to its peak at 1. The prior is", fontsize=12, color=MUTED)
    fig.text(0.04, 0.07, f"two imaginary flights, one each way, and moves the peak to {mode:.3f}.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "likelihood-prior-posterior.svg", "Likelihood, prior and posterior of the distress probability for flights below 65 F",
               f"Three curves over the probability from 0 to 1, each scaled to a peak of 1. The likelihood of 4 distress flights out of 4 rises to its maximum at {k / n:.3f}. The Beta(2, 2) prior peaks at 0.5. The posterior peaks at {mode:.3f}, with mean {mean:.3f}.")


def fits(w2):
    t = Path(w2).read_text(encoding="utf-8")
    b0, b1 = (float(v) for v in need(t, r"intercept (-?[\d.]+), slope per 10 F (-?[\d.]+)"))
    c0, c1 = (float(v) for v in need(t, r"direct:\s+intercept (-?[\d.]+), slope (-?[\d.]+)"))
    f = np.linspace(25, 85, 200)
    p = lambda a, b: 1 / (1 + np.exp(-(a + b * (f - 70) / 10)))
    fig = style.new_figure(7.4, 5.2)
    style.heading(fig, "Distress against launch temperature, and two fitted curves", "23 flights before Challenger; the last flight was launched at 31 F")
    ax = fig.add_axes([0.1, 0.3, 0.86, 0.48])
    ax.axvspan(25, 53, color=AMBER, alpha=0.18, linewidth=0)
    ax.text(39, 0.5, "no flight\nbelow 53 F", ha="center", va="center", fontsize=12, color=MUTED)
    rng = np.random.default_rng(1)
    for temp, d in FLIGHTS:
        ax.scatter([temp + rng.uniform(-0.4, 0.4)], [(1 if d else 0) + rng.uniform(-0.03, 0.03)], color=INK, s=26, alpha=0.8, zorder=4)
    ax.plot(f, p(b0, b1), color=BLUE, linewidth=2.4, label=f"maximum likelihood (slope {b1:.2f} per 10 F)")
    ax.plot(f, p(c0, c1), color=RED, linewidth=2.4, label=f"MAP, prior sd 1 (slope {c1:.2f})")
    ax.axvline(31, color=INK, linewidth=1.2, linestyle=":")
    ax.text(32, 0.06, "31 F", fontsize=12)
    ax.set_xlim(25, 85)
    ax.set_ylim(-0.1, 1.5)
    ax.set_yticks([0, 0.5, 1])
    ax.set_xlabel("launch temperature (F)")
    ax.set_ylabel("had distress (1) or not (0)")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", frameon=False, fontsize=12)
    fig.text(0.04, 0.12, "Both curves use the same 23 points. Below 53 F there are none,", fontsize=12, color=MUTED)
    fig.text(0.04, 0.07, "so everything in the shaded part is extrapolation.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "challenger-fits.svg", "Distress against launch temperature for 23 flights with a maximum likelihood and a MAP logistic curve",
               f"Dots for 23 flights, 7 with distress, at temperatures 53 to 81 F. A maximum likelihood logistic curve (slope {b1:.2f} per 10 F) and a MAP curve with a prior standard deviation of 1 (slope {c1:.2f}) both fall as temperature rises. The region below 53 F is shaded as holding no data; 31 F is marked.")


def separation(w3):
    t = Path(w3).read_text(encoding="utf-8")
    rows = re.findall(r"^\s*([\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)$", t.split("penalty alpha = 1 / C)")[1], flags=re.M)
    assert len(rows) == 8
    C = np.array([float(r[0]) for r in rows])
    slope = np.array([float(r[1]) for r in rows])
    ll = np.array([float(r[2]) for r in rows])
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "No maximum: the slope keeps growing as the prior widens", "Iris, setosa against versicolor on petal length (completely separated)")
    ax = fig.add_axes([0.1, 0.3, 0.76, 0.46])
    ax.plot(C, slope, color=RED, marker="o", linewidth=2.2, markersize=6)
    ax.set_xscale("log")
    ax.set_xlabel("prior variance C (wider prior to the right)")
    ax.set_ylabel("MAP slope", color=RED)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax2 = ax.twinx()
    ax2.spines["right"].set_visible(True)
    ax2.plot(C, ll, color=BLUE, marker="s", linewidth=2.0, markersize=5)
    ax2.set_yscale("symlog", linthresh=0.01)
    ax2.set_ylabel("log-likelihood (symlog)", color=BLUE)
    ax2.tick_params(axis="y", colors=MUTED)
    fig.text(0.04, 0.12, f"The log-likelihood climbs towards 0 ({ll[-1]:.6f} at the end), never reaching it:", fontsize=12, color=MUTED)
    fig.text(0.04, 0.07, "a bigger slope always fits better. The prior picks the answer.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "separation-slope.svg", "MAP slope and log-likelihood as the prior variance grows, for completely separated classes",
               "On a log axis of prior variance from 0.01 to 100,000 the MAP slope rises from " + f"{slope[0]:.2f} to {slope[-1]:.2f}" + " and the log-likelihood rises from " + f"{ll[0]:.1f} towards 0 ({ll[-1]:.6f})" + ", with no maximum.")


def collinear(w5):
    t = Path(w5).read_text(encoding="utf-8")
    rows = re.findall(r"^w\[(\d+)\s*\]\s*\|\s*(-?[\d.]+)\s*\|\s*(-?[\d.]+)\s*\|\s*(-?[\d.]+)\s*\|\s*(-?[\d.]+)", t, flags=re.M)
    assert len(rows) == 8
    v = np.array([[float(x) for x in r[1:]] for r in rows])
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "Same data, three estimators: the first 8 of 20 weights", "50 simulated examples; feature 5 is almost a copy of feature 0")
    ax = fig.add_axes([0.1, 0.3, 0.86, 0.46])
    x = np.arange(8)
    w = 0.2
    for i, (col, colour, label) in enumerate(((0, GREY, "truth"), (1, BLUE, "maximum likelihood"), (2, AMBER, "MAP, Gaussian prior"), (3, RED, "MAP, Laplace prior"))):
        ax.bar(x + (i - 1.5) * w, v[:, col], w, color=colour, label=label, zorder=3)
    ax.set_xticks(x)
    ax.set_xticklabels([f"w{i}" for i in range(8)])
    ax.axhline(0, color=SUBTLE_GREY, linewidth=1)
    ax.set_ylabel("weight")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.set_ylim(-10, 19)
    ax.legend(loc="upper left", frameon=False, fontsize=12, ncol=2)
    fig.text(0.04, 0.12, f"Maximum likelihood: w0 = {v[0, 1]:.2f} and its copy w5 = {v[5, 1]:.2f}; truth is 3 and 0.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.07, "The Laplace prior sets w4 to w7 to zero.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "collinear-weights.svg", "True weights and three estimates for 8 of 20 features when two features are nearly copies",
               f"Grouped bars for w0 to w7. Maximum likelihood gives w0 {v[0, 1]:.2f} and w5 {v[5, 1]:.2f}, against true values 3 and 0. The Gaussian-prior estimates are {v[0, 2]:.2f} and {v[5, 2]:.2f}; the Laplace-prior estimates are {v[0, 3]:.2f} and {v[5, 3]:.2f}.")




if __name__ == "__main__":
    curves(sys.argv[1])
    fits(sys.argv[2])
    separation(sys.argv[3])
    collinear(sys.argv[4])
