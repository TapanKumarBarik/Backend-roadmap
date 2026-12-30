"""Figures of content/ml/03-linear-models-and-svm/02-residual-diagnostics-multicollinearity-and-prediction-intervals.

Needs numpy, pandas, matplotlib, scikit-learn and statsmodels. The data are the ones of the lesson's programs (statsmodels' macrodata and stackloss,
scikit-learn's wine and diabetes), and the bootstrap uses the same seed as the lesson's swing.py, so the numbers on the pictures are the lesson's numbers.

    python scripts/figures/ml/m03_02_residual_diagnostics.py
"""
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import statsmodels.api as sm
import statsmodels.datasets as datasets
import style
from sklearn.datasets import load_diabetes, load_wine
from sklearn.linear_model import LinearRegression
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, SUBTLE

OUT = style.ROOT / "content/ml/03-linear-models-and-svm/02-residual-diagnostics-multicollinearity-and-prediction-intervals/images"
style.setup()
BLUE = "#2b5f8a"


def residual_axes(ax, title, xlabel, ylabel):
    ax.axhline(0, color=SUBTLE, lw=1.3, ls=(0, (5, 4)), zorder=1)
    ax.set_title(title, fontsize=12, loc="left", color=INK, fontweight="bold")
    ax.set_xlabel(xlabel)
    ax.set_ylabel(ylabel)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)


def curve():
    mac = datasets.macrodata.load_pandas().data
    t = np.arange(len(mac), dtype=float)
    gdp = mac["realgdp"].to_numpy()
    fit = sm.OLS(gdp, sm.add_constant(t)).fit()
    fig = style.new_figure(7, 3.9)
    style.heading(fig, "A curve in the residuals", "US real GDP by quarter, 1959 to 2009, fitted with a straight line in time")
    ax = fig.add_axes([0.1, 0.17, 0.38, 0.62])
    ax.scatter(1959 + t / 4, gdp / 1000, s=9, color=INK, alpha=0.75, linewidth=0)
    ax.plot(1959 + t / 4, fit.fittedvalues / 1000, color=AMBER, lw=2.6)
    ax.set_title("the data and the line", fontsize=12, loc="left", color=INK, fontweight="bold")
    ax.set_xlabel("year")
    ax.set_ylabel("trillions of 2005 dollars")
    ax.set_xticks([1960, 1980, 2000])
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax2 = fig.add_axes([0.6, 0.17, 0.37, 0.62])
    ax2.scatter(fit.fittedvalues / 1000, fit.resid / 1000, s=9, color=INK, alpha=0.75, linewidth=0)
    residual_axes(ax2, "residual against fitted", "fitted value (trillions)", "residual (trillions)")
    ax2.text(0.55, 0.97, "a U: too high at both ends,\ntoo low in the middle", transform=ax2.transAxes, ha="center", va="top", fontsize=12, color=AMBER_TEXT, fontweight="bold")
    style.save(fig, OUT / "residual-curve.svg", "A curve in the residuals of a straight-line fit",
               "Two panels. On the left, 203 quarters of US real GDP from 1959 to 2009 with a straight line fitted in time: the points bend away from the line. "
               "On the right, the residuals plotted against the fitted values form a U: positive at both ends and negative in the middle, so the straight line is the wrong shape.")


def funnel():
    wine = load_wine(as_frame=True).frame
    fig = style.new_figure(7, 3.9)
    style.heading(fig, "A funnel in the residuals", "Proline against alcohol in 178 wines, before and after taking the log of proline")
    panels = (("raw proline", wine["proline"], 0.14, "residual (proline units)"), ("log of proline", np.log(wine["proline"]), 0.6, "residual (log units)"))
    for title, target, left, ylabel in panels:
        fit = sm.OLS(target, sm.add_constant(wine["alcohol"])).fit()
        ax = fig.add_axes([left, 0.22, 0.36, 0.57])
        ax.scatter(fit.fittedvalues, fit.resid, s=11, color=INK, alpha=0.75, linewidth=0)
        residual_axes(ax, title, "fitted value", ylabel)
        thirds = pd.qcut(fit.fittedvalues, 3, labels=False)
        for k in range(3):
            lo, hi = fit.fittedvalues[thirds == k].min(), fit.fittedvalues[thirds == k].max()
            sd = fit.resid[thirds == k].std()
            ax.plot([lo, hi], [2 * sd, 2 * sd], color=AMBER, lw=3, solid_capstyle="butt")
            ax.plot([lo, hi], [-2 * sd, -2 * sd], color=AMBER, lw=3, solid_capstyle="butt")
    fig.text(0.04, 0.05, "amber bars: plus and minus 2 standard deviations in each third", fontsize=12, color=MUTED, ha="left", va="center")
    style.save(fig, OUT / "residual-funnel.svg", "A funnel in the residuals, and the log that removes it",
               "Two panels of residuals against fitted values for proline on alcohol in 178 wines. With raw proline the spread widens from left to right: "
               "the residual standard deviation is 178 in the lowest third of fitted values and 313 in the highest, a ratio of 1.76. With the log of proline the "
               "spread is even across the plot, the ratio is 1.09. Amber bars mark plus and minus two standard deviations in each third.")


def outlier():
    data = datasets.stackloss.load_pandas()
    fit = sm.OLS(data.endog, sm.add_constant(data.exog)).fit()
    influence = fit.get_influence()
    student = influence.resid_studentized_external
    cook = influence.cooks_distance[0]
    days = np.arange(1, len(student) + 1)
    fig = style.new_figure(7, 3.9)
    style.heading(fig, "One day that does not fit", "Studentized residual of each of 21 days of a plant, from a fit that uses all 21")
    ax = fig.add_axes([0.1, 0.25, 0.87, 0.55])
    colors = [AMBER if abs(v) > 3 else INK for v in student]
    ax.bar(days, student, color=colors, edgecolor=PAPER, linewidth=0.8, zorder=3)
    for level in (2, -2):
        ax.axhline(level, color=SUBTLE, lw=1.2, ls=(0, (5, 4)))
    for level in (3, -3):
        ax.axhline(level, color=RED, lw=1.2, ls=(0, (5, 4)))
    ax.axhline(0, color=INK, lw=1.0)
    ax.set_xticks([1, 5, 10, 15, 20, 21])
    ax.set_xlabel("day")
    ax.set_ylabel("studentized residual")
    ax.set_ylim(-4.3, 3)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.annotate(f"day 21: {student[20]:.2f}\nCook's distance {cook[20]:.2f}", xy=(21, student[20]), xytext=(19.4, -3.62), fontsize=12, color=AMBER_TEXT,
                fontweight="bold", va="center", ha="right", arrowprops={"arrowstyle": "-|>", "color": MUTED, "lw": 1.2, "shrinkA": 2, "shrinkB": 3})
    fig.text(0.1, 0.04, "grey dashes: plus and minus 2     red dashes: plus and minus 3", fontsize=12, color=MUTED, ha="left", va="center")
    style.save(fig, OUT / "residual-outlier.svg", "One outlying day among 21",
               "A bar chart of the studentized residual of each of 21 days of the stack-loss data. Twenty bars lie between about minus 1.1 and plus 2.1; the bar for "
               f"day 21 reaches {student[20]:.2f}, beyond the minus 3 line, and its Cook's distance is {cook[20]:.2f}.")


def swing():
    X, y = load_diabetes(return_X_y=True, as_frame=True)
    rng = np.random.default_rng(0)
    draws = [rng.integers(0, len(y), len(y)) for _ in range(1000)]
    coefs = pd.DataFrame([LinearRegression().fit(X.iloc[i], y.iloc[i]).coef_ for i in draws], columns=X.columns)
    from statsmodels.stats.outliers_influence import variance_inflation_factor
    design = sm.add_constant(X).to_numpy()
    vif = {c: variance_inflation_factor(design, k + 1) for k, c in enumerate(X.columns)}
    order = ["s1", "s2", "s3", "s4", "s5", "bmi", "bp", "sex", "s6", "age"]
    fig = style.new_figure(7, 4.9)
    style.heading(fig, "Coefficients swing when columns are correlated", "Middle 90% of 1,000 bootstrap refits on 442 patients; amber = VIF above 5")
    ax = fig.add_axes([0.2, 0.13, 0.55, 0.7])
    for k, name in enumerate(order):
        lo, hi = coefs[name].quantile(0.05), coefs[name].quantile(0.95)
        color = AMBER if vif[name] > 5 else INK
        ax.plot([lo, hi], [k, k], color=color, lw=6, solid_capstyle="butt", zorder=3)
        ax.plot([coefs[name].mean()], [k], marker="o", color=PAPER, markeredgecolor=INK, markersize=6, zorder=4)
        ax.text(1.12, k, f"VIF {vif[name]:.1f}", transform=ax.get_yaxis_transform(), ha="left", va="center", fontsize=12, color=AMBER_TEXT if vif[name] > 5 else MUTED)
    ax.axvline(0, color=INK, lw=1.0)
    ax.set_yticks(range(len(order)))
    ax.set_yticklabels(order)
    ax.invert_yaxis()
    ax.set_xlabel("coefficient")
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    style.save(fig, OUT / "coefficient-swing.svg", "Bootstrap range of each coefficient in the diabetes regression",
               "For each of the 10 columns of the diabetes data, a bar from the 5th to the 95th percentile of its coefficient over 1,000 bootstrap refits. "
               "The columns with a variance inflation factor above 5 (s1, s2, s3, s4, s5) have long bars; s1 and s2 reach across zero or nearly so. "
               "The columns with a factor near 1 (bmi, bp, sex, s6, age) have short bars.")


def bands():
    X, y = load_diabetes(return_X_y=True, as_frame=True)
    rng = np.random.default_rng(3)
    order = rng.permutation(len(y))
    a, b = order[:221], order[221:]
    fit = sm.OLS(y.iloc[a], sm.add_constant(X.iloc[a][["bmi"]])).fit()
    grid = pd.DataFrame({"bmi": np.linspace(X["bmi"].min(), X["bmi"].max(), 80)})
    frame = fit.get_prediction(sm.add_constant(grid, has_constant="add")).summary_frame(alpha=0.10)
    test = sm.add_constant(X.iloc[b][["bmi"]])
    test_frame = fit.get_prediction(test).summary_frame(alpha=0.10)
    inside = ((y.iloc[b].to_numpy() >= test_frame["obs_ci_lower"].to_numpy()) & (y.iloc[b].to_numpy() <= test_frame["obs_ci_upper"].to_numpy())).mean()
    inside_ci = ((y.iloc[b].to_numpy() >= test_frame["mean_ci_lower"].to_numpy()) & (y.iloc[b].to_numpy() <= test_frame["mean_ci_upper"].to_numpy())).mean()
    print(f"bands figure: share of the 221 held-out patients inside the 90% prediction band {inside:.3f}, inside the confidence band {inside_ci:.3f}")
    fig = style.new_figure(7, 4.9)
    style.heading(fig, "Two bands around one line", "Progression against scaled body-mass index; line fitted on 221 patients")
    ax = fig.add_axes([0.1, 0.3, 0.87, 0.52])
    ax.scatter(X.iloc[b]["bmi"], y.iloc[b], s=12, color=INK, alpha=0.6, linewidth=0, zorder=2)
    ax.fill_between(grid["bmi"], frame["obs_ci_lower"], frame["obs_ci_upper"], color=AMBER, alpha=0.28, linewidth=0, zorder=1)
    ax.fill_between(grid["bmi"], frame["mean_ci_lower"], frame["mean_ci_upper"], color=BLUE, alpha=0.85, linewidth=0, zorder=3)
    ax.plot(grid["bmi"], frame["mean"], color=PAPER, lw=1.2, zorder=4)
    ax.set_xlabel("body-mass index (scaled)")
    ax.set_ylabel("disease progression")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    fig.text(0.04, 0.115, f"amber: 90% prediction interval, holds {inside:.0%} of 221 held-out patients", fontsize=12, color=AMBER_TEXT, ha="left", va="center")
    fig.text(0.04, 0.055, f"blue: 90% confidence interval for the line, holds {inside_ci:.0%} of them", fontsize=12, color=BLUE, ha="left", va="center")
    style.save(fig, OUT / "ci-and-pi-bands.svg", "Confidence band and prediction band around a fitted line",
               "A scatter of 221 held-out diabetes patients (progression against scaled body-mass index) with a fitted line from a different 221 patients. "
               f"A narrow band is the 90 percent confidence interval for the line; it holds {inside_ci:.0%} of the held-out points. A wide band is the 90 percent "
               f"prediction interval for a new patient; it holds {inside:.0%}.")


if __name__ == "__main__":
    curve()
    funnel()
    outlier()
    swing()
    bands()
