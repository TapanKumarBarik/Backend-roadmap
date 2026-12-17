"""Figures of content/ml/03-linear-models-and-svm/02-polynomial-features-and-model-complexity.

Needs numpy, matplotlib and scikit-learn. The data are the 392 cars of the UCI Auto MPG table (scripts/figures/ml/m03_data.py) and Runge's function. Every number in a
picture is computed here with the same calls as the lesson's workflows (same split, same cut, same pipelines), so the pictures and the printed outputs agree.
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import style
from m03_data import auto_mpg
from numpy.polynomial import chebyshev, legendre
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import PolynomialFeatures, SplineTransformer, StandardScaler
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, SUBTLE

OUT = style.ROOT / "content/ml/03-linear-models-and-svm/02-polynomial-features-and-model-complexity/images"
style.setup()
BLUE = "#2b5f8a"
TEAL = "#1d7f72"

cars = np.array(auto_mpg())
mpg, hp = cars[:, 0], cars[:, 1]
X, y = hp.reshape(-1, 1), mpg
grid = np.linspace(hp.min(), hp.max(), 400)


def poly_model(k):
    return make_pipeline(StandardScaler(), PolynomialFeatures(k), LinearRegression())


def rmse(model, A, b):
    return float(np.sqrt(np.mean((model.predict(A) - b) ** 2)))


# ---- figure 1: the same cars, four degrees --------------------------------------------------------------------------------------------------------------------
def fits():
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=118, random_state=0)
    fig = style.new_figure(7.4, 5.4)
    style.heading(fig, "More degrees, a more flexible curve", "392 cars; fitted on 274 (grey), 118 held out (hollow)")
    ax = fig.add_axes([0.1, 0.13, 0.86, 0.69])
    ax.scatter(X_train, y_train, s=14, color=SUBTLE, alpha=0.55, linewidths=0, zorder=1)
    ax.scatter(X_test, y_test, s=22, facecolor="none", edgecolor=MUTED, linewidths=1.0, zorder=1)
    spec = [(1, BLUE, "-"), (2, TEAL, "-"), (6, AMBER_TEXT, "-"), (10, RED, "-")]
    rows = []
    for k, colour, style_ in spec:
        m = poly_model(k).fit(X_train, y_train)
        tr, te = rmse(m, X_train, y_train), rmse(m, X_test, y_test)
        rows.append((k, tr, te))
        ax.plot(grid, m.predict(grid.reshape(-1, 1)), style_, color=colour, lw=2.4, zorder=3, label=f"degree {k}: train {tr:.2f}, test {te:.2f}")
    ax.set_xlabel("horsepower")
    ax.set_ylabel("miles per gallon")
    ax.set_ylim(5, 50)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper right", frameon=False, fontsize=12)
    style.save(fig, OUT / "poly-degree-fits.svg", "Polynomial fits of degree 1, 2, 6 and 10 to the Auto MPG cars",
               "A scatter of miles per gallon against horsepower for 392 cars with four fitted curves. The straight line is too stiff for the bend in the data; the degree-2 curve "
               "follows the bend; degrees 6 and 10 follow degree 2 over the crowd of cars and differ at the two ends, where cars are scarce, with wiggles at both. "
               "The root-mean-square errors on the 274 fitting cars and the 118 held-out cars are in the legend.")
    return rows


# ---- figure 2: error and conditioning against degree ------------------------------------------------------------------------------------------------------------
def error_and_conditioning():
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=118, random_state=0)
    degrees = list(range(1, 11))
    train, test = [], []
    for k in degrees:
        m = poly_model(k).fit(X_train, y_train)
        train.append(rmse(m, X_train, y_train))
        test.append(rmse(m, X_test, y_test))
    raw_train = []
    for k in degrees:
        A = PolynomialFeatures(k).fit_transform(X_train)
        m = LinearRegression(fit_intercept=False).fit(A, y_train)
        raw_train.append(rmse(m, A, y_train))
    t = 2 * (hp - hp.min()) / (hp.max() - hp.min()) - 1
    conds = {
        "powers of hp as measured": [np.linalg.cond(np.vander(hp, k + 1, increasing=True)) for k in degrees],
        "powers of t in [-1, 1]": [np.linalg.cond(np.vander(t, k + 1, increasing=True)) for k in degrees],
        "Legendre polynomials of t": [np.linalg.cond(legendre.legvander(t, k)) for k in degrees],
    }
    fig = style.new_figure(7.6, 4.9)
    style.heading(fig, "Error flattens; conditioning does not", "Auto MPG cars; left: the error, right: the design matrix")
    a1 = fig.add_axes([0.085, 0.15, 0.4, 0.66])
    a1.plot(degrees, train, "-o", color=BLUE, lw=2.2, ms=5, label="train")
    a1.plot(degrees, test, "-o", color=AMBER_TEXT, lw=2.2, ms=5, label="test")
    a1.plot(degrees, raw_train, "--", color=RED, lw=2.0, label="train, hp unscaled")
    a1.set_ylim(3.5, 25)
    a1.set_yscale("log")
    a1.set_yticks([4, 6, 10, 20])
    a1.set_yticklabels(["4", "6", "10", "20"])
    a1.minorticks_off()
    a1.set_xlabel("degree")
    a1.set_ylabel("RMSE, mpg")
    a1.set_xticks([1, 2, 4, 6, 8, 10])
    a1.grid(True, axis="y")
    a1.legend(loc="upper left", frameon=False, fontsize=11)
    a2 = fig.add_axes([0.59, 0.15, 0.38, 0.66])
    for (name, vals), colour in zip(conds.items(), [RED, AMBER_TEXT, TEAL]):
        a2.plot(degrees, vals, "-o", color=colour, lw=2.2, ms=5, label=name)
    a2.axhline(1e16, color=MUTED, lw=1.3, ls=(0, (5, 4)))
    a2.text(1.1, 1.5e13, "double precision runs out", fontsize=11, color=MUTED)
    a2.set_yscale("log")
    a2.set_ylim(1, 1e29)
    a2.set_yticks([1, 1e8, 1e16, 1e24])
    a2.set_yticklabels(["1", "1e8", "1e16", "1e24"])
    a2.minorticks_off()
    a2.set_xlabel("degree")
    a2.set_ylabel("condition number")
    a2.set_xticks([1, 2, 4, 6, 8, 10])
    a2.grid(True, axis="y")
    a2.legend(loc="upper left", frameon=False, fontsize=11)
    style.save(fig, OUT / "poly-error-and-conditioning.svg", "Error and condition number against polynomial degree",
               "Left: train and test root-mean-square error against degree for the Auto MPG cars with scaled columns. Both fall from degree 1 to degree 2 and are nearly flat after; "
               "a dashed red line shows the training error of the same fit with horsepower unscaled, which rises after degree 2, which cannot happen for a least-squares fit "
               "and is the solver giving up. Right: the condition number of the design matrix against degree for three bases; powers of raw horsepower pass 1e16 at degree 6.")
    return conds


# ---- figure 3: extrapolation --------------------------------------------------------------------------------------------------------------------------------------
def extrapolation():
    cut = 120
    tr, he = hp <= cut, hp > cut
    fig = style.new_figure(7.4, 5.4)
    style.heading(fig, "Fit on the cars up to 120 hp, then ask about the rest", "The 102 cars above 120 hp (hollow) were never shown to the fits")
    ax = fig.add_axes([0.1, 0.13, 0.86, 0.69])
    ax.axvspan(cut, hp.max() + 12, color=AMBER, alpha=0.12, zorder=0)
    ax.scatter(hp[tr], mpg[tr], s=14, color=SUBTLE, alpha=0.6, linewidths=0, zorder=1)
    ax.scatter(hp[he], mpg[he], s=24, facecolor="none", edgecolor=INK, linewidths=1.1, zorder=2)
    g = np.linspace(hp.min(), hp.max() + 12, 400).reshape(-1, 1)
    spec = [(1, BLUE), (2, TEAL), (3, AMBER_TEXT), (5, RED)]
    rows = []
    for k, colour in spec:
        m = poly_model(k).fit(X[tr], y[tr])
        err = rmse(m, X[he], y[he])
        rows.append((k, err))
        yy = np.clip(m.predict(g), -30, 90)
        ax.plot(g[:, 0], yy, color=colour, lw=2.4, zorder=3, label=f"degree {k}: held-out RMSE {err:,.1f}")
    ax.set_ylim(-5, 50)
    ax.set_xlim(hp.min() - 4, hp.max() + 12)
    ax.set_xlabel("horsepower")
    ax.set_ylabel("miles per gallon")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper right", frameon=False, fontsize=11)
    style.save(fig, OUT / "poly-extrapolation.svg", "Polynomial fits trained on cars up to 120 hp and judged on the rest",
               "A scatter of miles per gallon against horsepower with the 290 cars up to 120 hp in grey and the 102 faster cars as hollow circles in a shaded region the models never "
               "saw. Degree 1 and degree 2 curves stay near the held-out cars (degree 1 too high, degree 2 close); degree 3 and degree 5 curves leave the plot: the degree 3 curve "
               "predicts hundreds of miles per gallon and the degree 5 curve thousands. The held-out errors are in the legend.")
    return rows


# ---- figure 4: Runge ---------------------------------------------------------------------------------------------------------------------------------------------
def runge():
    f = lambda x: 1 / (1 + 25 * x**2)
    xs = np.linspace(-1, 1, 801)
    n = 10
    x_eq = np.linspace(-1, 1, n + 1)
    x_ch = np.cos((2 * np.arange(n + 1) + 1) * np.pi / (2 * n + 2))
    fig = style.new_figure(7.4, 4.9)
    style.heading(fig, "Runge's function: more points, wilder edges", "Degree 10 through 11 points of 1 / (1 + 25 x²)")
    ax = fig.add_axes([0.1, 0.15, 0.86, 0.67])
    ax.plot(xs, f(xs), color=INK, lw=2.6, label="the function", zorder=4)
    errs = {}
    for nodes, colour, label in [(x_eq, RED, "11 equally spaced points"), (x_ch, TEAL, "11 Chebyshev points")]:
        c = np.linalg.solve(chebyshev.chebvander(nodes, n), f(nodes))
        yy = chebyshev.chebval(xs, c)
        errs[label] = float(np.max(np.abs(yy - f(xs))))
        ax.plot(xs, yy, color=colour, lw=2.2, label=f"{label}: largest error {errs[label]:.2f}", zorder=3)
        ax.plot(nodes, f(nodes), "o", color=colour, ms=5, mec=PAPER, zorder=5)
    ax.set_ylim(-0.6, 1.25)
    ax.set_xlabel("x")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="lower center", frameon=False, fontsize=11)
    style.save(fig, OUT / "poly-runge.svg", "Interpolating Runge's function with a degree-10 polynomial",
               "The bell-shaped function 1 over 1 plus 25 x squared on the interval from -1 to 1, with two degree-10 polynomials through 11 of its points. The one through equally "
               "spaced points swings below zero and overshoots near both ends, with largest error about 1.9. The one through Chebyshev points, which bunch towards the ends, stays "
               "close to the curve everywhere, with largest error about 0.11.")
    return errs


if __name__ == "__main__":
    print("fits (degree, train, test):", [(k, round(a, 3), round(b, 3)) for k, a, b in fits()])
    c = error_and_conditioning()
    print("extrapolation (degree, held-out RMSE):", [(k, round(e, 2)) for k, e in extrapolation()])
    print("runge:", {k: round(v, 3) for k, v in runge().items()})
