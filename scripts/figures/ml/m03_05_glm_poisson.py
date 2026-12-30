"""Figures of content/ml/03-linear-models-and-svm/05-generalized-linear-models-and-poisson-regression.

Needs numpy, pandas, matplotlib and statsmodels. The data are statsmodels' randhie (20,190 people) and cpunish (17 states), the same as the lesson's programs,
and the fits are the lesson's own (OLS and a Poisson GLM on the same columns), so the numbers on the pictures are the lesson's numbers.

    python scripts/figures/ml/m03_05_glm_poisson.py
"""
import sys
from math import exp, factorial
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import statsmodels.api as sm
import statsmodels.datasets as datasets
import style
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, SUBTLE

OUT = style.ROOT / "content/ml/03-linear-models-and-svm/05-generalized-linear-models-and-poisson-regression/images"
style.setup()
BLUE = "#2b5f8a"


def mean_functions():
    eta = np.linspace(-4, 4, 200)
    panels = (("linear regression", "identity", eta, "any real\nnumber", INK),
              ("logistic regression", "logistic", 1 / (1 + np.exp(-eta)), "between\n0 and 1", BLUE),
              ("Poisson regression", "exp", np.exp(eta), "never\nbelow 0", AMBER_TEXT))
    fig = style.new_figure(7, 3.6)
    style.heading(fig, "One linear predictor, three links", "Each link keeps the expected value inside the range its target allows")
    for k, (name, link, mu, rng_text, color) in enumerate(panels):
        ax = fig.add_axes([0.085 + k * 0.32, 0.26, 0.25, 0.5])
        ax.plot(eta, mu, color=color, lw=2.8)
        ax.axhline(0, color=SUBTLE, lw=1.1, ls=(0, (5, 4)))
        ax.set_xlabel("linear predictor")
        ax.set_title(name, fontsize=12, loc="left", color=INK, fontweight="bold")
        ax.grid(True, axis="y")
        ax.set_axisbelow(True)
        ax.set_xticks([-4, 0, 4])
        if k == 2:
            ax.set_ylim(-3, 30)
        if k == 1:
            ax.set_ylim(-0.1, 1.1)
        if k == 0:
            ax.set_ylim(-5, 5)
        if k == 2:
            ax.text(0.05, 0.95, f"{link}:\n{rng_text}", transform=ax.transAxes, ha="left", va="top", fontsize=12, color=color, fontweight="bold")
        else:
            ax.text(0.96, 0.05, f"{link}:\n{rng_text}", transform=ax.transAxes, ha="right", va="bottom", fontsize=12, color=color, fontweight="bold")
    fig.text(0.085, 0.05, "expected value on the vertical axis; the dashed line is zero", fontsize=12, color=MUTED, ha="left", va="center")
    style.save(fig, OUT / "mean-functions.svg", "Identity, logistic and exponential mean functions",
               "Three small charts of the expected value against the linear predictor from minus 4 to 4. Linear regression uses the identity, a straight line that can "
               "take any real value. Logistic regression uses the logistic curve, which stays between 0 and 1. Poisson regression uses the exponential, which stays above 0 "
               "and grows fast.")


def poisson_pmf():
    fig = style.new_figure(7, 4.0)
    style.heading(fig, "The Poisson distribution at three means", "Mean and variance are the same number, so the spread grows with the level")
    ax = fig.add_axes([0.09, 0.2, 0.88, 0.58])
    for mu, color, label in ((1.0, INK, "mean 1"), (5.0, BLUE, "mean 5"), (15.0, AMBER_TEXT, "mean 15")):
        k = np.arange(0, 34)
        pmf = np.array([exp(-mu) * mu ** int(i) / factorial(int(i)) for i in k])
        ax.plot(k, pmf, color=color, lw=1.6, marker="o", markersize=5.5)
        ax.text(mu + (1.4 if mu < 5 else 0.5), pmf[int(mu)] + 0.012, f"{label}, sd {np.sqrt(mu):.2f}", color=color, fontsize=12, fontweight="bold", ha="left")
    ax.set_xlabel("count")
    ax.set_ylabel("probability")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.set_xlim(-0.5, 32)
    fig.text(0.09, 0.06, "sd = square root of the mean: 1.00, 2.24 and 3.87", fontsize=12, color=MUTED, ha="left", va="center")
    style.save(fig, OUT / "poisson-pmf.svg", "Poisson probabilities for means 1, 5 and 15",
               "Probability of each count from 0 to 33 for a Poisson variable with mean 1, mean 5 and mean 15. The curves get lower and wider as the mean grows; "
               "the standard deviation is the square root of the mean: 1.00, 2.24 and 3.87.")


def variance_vs_mean():
    data = datasets.randhie.load_pandas().data
    columns = ["lncoins", "idp", "physlm", "disea", "hlthg", "hlthf", "hlthp"]
    X, y = sm.add_constant(data[columns]), data["mdvis"]
    fit = sm.GLM(y, X, family=sm.families.Poisson()).fit()
    groups = pd.qcut(fit.fittedvalues, 10, labels=False)
    table = pd.DataFrame({"mean": y, "var": y}).groupby(groups.to_numpy()).agg(mean=("mean", "mean"), var=("var", "var"))
    fig = style.new_figure(7, 4.3)
    style.heading(fig, "The spread of a count grows with its mean", "20,190 people in ten groups by predicted doctor visits")
    ax = fig.add_axes([0.1, 0.19, 0.86, 0.62])
    top = 62
    ax.plot([0, 6], [0, 6], color=SUBTLE, lw=2.0, ls=(0, (6, 4)))
    ax.scatter(table["mean"], table["var"], s=70, color=AMBER, edgecolor=INK, linewidth=1.4, zorder=3)
    ax.set_xlim(1, 6.2)
    ax.set_ylim(0, top)
    ax.set_xlabel("mean number of visits in the group")
    ax.set_ylabel("variance of the number of visits")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.text(5.9, 16, "dashed: variance = mean\n(what a Poisson says)", color=MUTED, fontsize=12, ha="right", va="top")
    ax.text(1.2, 58, "observed: 5 to 9 times the mean,\nand rising with it", color=AMBER_TEXT, fontsize=12, fontweight="bold", va="top")
    style.save(fig, OUT / "variance-vs-mean.svg", "Variance against mean of doctor visits in ten groups",
               "A scatter of the variance of the number of doctor visits against its mean, for ten groups of people ordered by predicted visits. The dashed line is where "
               "variance equals mean, which a Poisson distribution would give. The ten points sit far above it, from a variance of 9.7 at a mean of 1.6 to 52.7 at a mean of 5.6, and rise with the mean.")


def negative_predictions():
    d = datasets.cpunish.load_pandas().data
    y = d["EXECUTIONS"]
    X = sm.add_constant(d[["INCOME", "PERPOVERTY", "PERBLACK", "VC100k96", "SOUTH", "DEGREE"]])
    ols = sm.OLS(y, X).fit().fittedvalues
    poisson = sm.GLM(y, X, family=sm.families.Poisson()).fit().fittedvalues
    fig = style.new_figure(7, 4.3)
    style.heading(fig, "Counts below zero", "Executions in 17 US states, 1996: OLS and Poisson predictions")
    ax = fig.add_axes([0.1, 0.19, 0.86, 0.62])
    ax.axhspan(-8, 0, color=AMBER, alpha=0.22, linewidth=0, zorder=0)
    ax.axhline(0, color=SUBTLE, lw=1.2)
    ax.plot([0, 38], [0, 38], color=SUBTLE, lw=1.6, ls=(0, (6, 4)))
    ax.scatter(y, poisson, s=60, color=BLUE, edgecolor=PAPER, linewidth=1.2, zorder=3, label="Poisson")
    ax.scatter(y, ols, s=60, marker="s", color=INK, edgecolor=PAPER, linewidth=1.2, zorder=3, label="OLS")
    ax.set_xlim(-1, 39)
    ax.set_ylim(-8, 38)
    ax.set_xlabel("actual executions")
    ax.set_ylabel("predicted executions")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.text(38.5, -4.3, "below zero: impossible for a count", color=AMBER_TEXT, fontsize=12, fontweight="bold", ha="right", va="center")
    ax.text(0.03, 0.96, "squares: OLS    circles: Poisson    dashed: perfect", transform=ax.transAxes, fontsize=12, color=INK, va="top")
    style.save(fig, OUT / "negative-predictions.svg", "OLS predicts negative counts for three states",
               "A scatter of predicted against actual executions for 17 US states. Circles are from a Poisson model and all stay above zero, the smallest being 0.53. "
               "Squares are from ordinary least squares, and three of them fall below zero, down to minus 5.82, in a shaded band marked as impossible for a count. "
               "A dashed diagonal marks a perfect prediction.")


if __name__ == "__main__":
    mean_functions()
    poisson_pmf()
    variance_vs_mean()
    negative_predictions()
