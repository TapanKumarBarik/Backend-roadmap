"""Figures of content/ml/03-linear-models-and-svm/01-gradient-descent-for-linear-regression.

Needs numpy, matplotlib, statsmodels (the Engel households) and scikit-learn (the diabetes patients). Every number in a picture is computed here, from the
data, by running gradient descent: the chart of steps needed per setup is the formula checked against runs wherever a run is short enough to do.
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import statsmodels.api as sm
import style
from sklearn.datasets import load_diabetes
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, RULE, SUBTLE

MODULE = style.ROOT / "content/ml/03-linear-models-and-svm/01-gradient-descent-for-linear-regression"
OUT = MODULE / "images"
style.setup()

BLUE = "#2b5f8a"
TEAL = "#1d7f72"

LONGLEY = """60323 83.0 234289 2356 1590 107608 1947
61122 88.5 259426 2325 1456 108632 1948
60171 88.2 258054 3682 1616 109773 1949
61187 89.5 284599 3351 1650 110929 1950
63221 96.2 328975 2099 3099 112075 1951
63639 98.1 346999 1932 3594 113270 1952
64989 99.0 365385 1870 3547 115094 1953
63761 100.0 363112 3578 3350 116219 1954
66019 101.2 397469 2904 3048 117388 1955
67857 104.6 419180 2822 2857 118734 1956
68169 108.4 442769 2936 2798 120445 1957
66513 110.8 444546 4681 2637 121950 1958
68655 112.6 482704 3813 2552 123366 1959
69564 114.2 502601 3931 2514 125368 1960
69331 115.7 518173 4806 2572 127852 1961
70551 116.9 554894 4007 2827 130081 1962"""


# ---- the problems: a design matrix with a column of ones, in three coordinate systems ----------------------------------------------------------------
def three_views(features, target):
    """(raw, centred, standardised) design matrices, each with a leading column of ones; the target is untouched."""
    n = len(target)
    mean, std = features.mean(axis=0), features.std(axis=0)
    ones = np.ones((n, 1))
    return {
        "As measured": np.hstack([ones, features]),
        "Mean removed": np.hstack([ones, features - mean]),
        "Standardised": np.hstack([ones, (features - mean) / std]),
    }, np.asarray(target, float)


def problems():
    five = three_views(np.array([[1.0], [2], [3], [4], [5]]), [2, 3, 5, 4, 6])
    engel = sm.datasets.engel.load_pandas().data
    eng = three_views(engel[["income"]].to_numpy(), engel["foodexp"].to_numpy())
    diab = load_diabetes(scaled=False)
    dia = three_views(diab.data, diab.target)
    table = np.array([[float(v) for v in line.split()] for line in LONGLEY.splitlines()])
    lon = three_views(table[:, 1:], table[:, 0])
    return {"Five points": five, "Engel": eng, "Diabetes": dia, "Longley": lon}


def hessian(X):
    """H = (2/n) X'X, the constant curvature of J(w) = (1/n)||Xw - y||^2."""
    return 2.0 * X.T @ X / len(X)


def eig_range(X):
    e = np.linalg.eigvalsh(hessian(X))
    return e[0], e[-1]


def steps_to_shrink(kappa, factor):
    """Steps at the best step size for the error to fall by `factor` (the formula of section 3)."""
    if kappa <= 1.0 + 1e-12:
        return 1.0
    return np.log(1.0 / factor) / np.log1p(-2.0 / (kappa + 1.0))  # rho = (kappa - 1) / (kappa + 1) = 1 - 2 / (kappa + 1), kept exact when kappa is huge


def measured_steps(X, y, eta, factor, cap):
    """Run gradient descent in Gram form, g = H w - (2/n) X'y, until the error (sqrt of J - J*) has fallen by `factor`; None if cap steps are not enough."""
    n = len(y)
    H = hessian(X)
    b = 2.0 * X.T @ y / n
    w_star = np.linalg.lstsq(X, y, rcond=None)[0]

    def err(w):
        d = w - w_star
        return float(np.sqrt(max(d @ (H / 2) @ d, 0.0)))

    w = np.zeros(X.shape[1])
    e0 = err(w)
    for t in range(1, cap + 1):
        w = w - eta * (H @ w - b)
        if not np.isfinite(w).all():
            return None
        if err(w) <= e0 / factor:
            return t
    return None


# ---- figure 1: the same data in three units -----------------------------------------------------------------------------------------------------------
def three_units():
    views, y = problems()["Five points"]
    fig = style.new_figure(7.4, 4.3)
    style.heading(fig, "The same five points, in three units for x", "Ten steps of gradient descent, each with the best step size for its units")
    axes = fig.subplots(1, 3, gridspec_kw={"left": 0.04, "right": 0.975, "bottom": 0.2, "top": 0.79, "wspace": 0.1})
    for ax, (name, X) in zip(axes, views.items()):
        H = hessian(X)
        lo, hi = eig_range(X)
        kappa = hi / lo
        eta = 2.0 / (hi + lo)
        n = len(y)
        w_star = np.linalg.lstsq(X, y, rcond=None)[0]
        path = [np.zeros(2)]
        for _ in range(10):
            w = path[-1]
            path.append(w - eta * (2.0 * X.T @ (X @ w - y) / n))
        path = np.array(path)
        d0 = path[0] - w_star
        gap = lambda p: float((p - w_star) @ (H / 2) @ (p - w_star))
        left = np.sqrt(gap(path[-1]) / gap(path[0]))
        pts = np.vstack([path, w_star])
        mid = (pts.max(axis=0) + pts.min(axis=0)) / 2
        half = (pts.max(axis=0) - pts.min(axis=0)).max() / 2 * 1.25
        grid = np.linspace(-1, 1, 160)
        bb, ww = np.meshgrid(mid[0] + grid * half, mid[1] + grid * half)
        d = np.stack([bb - w_star[0], ww - w_star[1]])
        A = H / 2
        z = A[0, 0] * d[0] ** 2 + 2 * A[0, 1] * d[0] * d[1] + A[1, 1] * d[1] ** 2
        g0 = gap(path[0])
        ax.contour(bb, ww, z, levels=[g0 * 0.25 ** k for k in range(6, -1, -1)], colors=[SUBTLE], linewidths=1.1)
        ax.plot(path[:, 0], path[:, 1], "-", color=TEAL, lw=2.2, zorder=3)
        ax.plot(path[1:, 0], path[1:, 1], "o", color=TEAL, ms=4.5, zorder=4)
        ax.plot(*path[0], "o", ms=9, mfc=PAPER, mec=INK, mew=2.2, zorder=5)
        ax.plot(*w_star, marker="X", ms=11, color=RED, mec=PAPER, zorder=6)
        ax.set_xlim(mid[0] - half, mid[0] + half)
        ax.set_ylim(mid[1] - half, mid[1] + half)
        ax.set_aspect("equal")
        ax.set_xticks([])
        ax.set_yticks([])
        ax.set_title(name, fontsize=12, fontweight="bold", loc="left")
        ax.set_xlabel(f"κ = {kappa:.0f}" if kappa > 1.5 else "κ = 1", fontsize=12, color=INK, labelpad=5, fontweight="bold")
        ax.text(0.5, -0.17, "error left: " + (f"{left:.2f}" if left > 0.005 else "0.00"), transform=ax.transAxes, ha="center", va="top", fontsize=12, color=MUTED)
        for s in ax.spines.values():
            s.set_visible(True)
            s.set_color(CARD_EDGE)
    style.save(fig, OUT / "gd-three-units.svg", "Gradient descent on one set of data in three units for x",
               "Three contour plots of the squared error for the same five points. As measured, the contours are a long tilted oval with a condition number of 70, and ten "
               "steps zigzag across it and leave 0.75 of the error. With the mean of x removed the oval is nearly round, the condition number is 2 and ten steps reach the "
               "minimum. Standardised, the contours are circles and a single step lands on the minimum.")
    return left


# ---- figure 2: how many steps does each step size need? -------------------------------------------------------------------------------------------------
def step_size_cliff():
    views, y = problems()["Diabetes"]
    X = views["Standardised"]
    lo, hi = eig_range(X)
    kappa = hi / lo
    limit, best = 2.0 / hi, 2.0 / (hi + lo)
    factor = 1e6
    fracs = np.concatenate([np.linspace(0.02, 0.99, 260), np.linspace(0.99, 0.99995, 120)])
    etas = fracs * limit
    rho = np.maximum(np.abs(1 - etas * lo), np.abs(1 - etas * hi))
    theory = np.log(1 / factor) / np.log(rho)
    probes = [0.05, 0.1, 0.25, 0.5, 0.75, 0.9]
    measured = []
    for f in probes + [best / limit]:
        t = measured_steps(X, y, f * limit, factor, 400000)
        measured.append((f, t))
    blown = [(f, measured_steps(X, y, f * limit, factor, 3000)) for f in (1.02, 1.05, 1.1)]
    fig = style.new_figure(7.2, 5.1)
    style.heading(fig, "Too small is slow, too large is a cliff", f"Steps to cut the error a million-fold, standardised diabetes data (κ = {kappa:.0f})")
    ax = fig.add_axes([0.18, 0.14, 0.78, 0.68])
    ax.plot(fracs, theory, color=AMBER_TEXT, lw=2.6, zorder=2, label="the formula")
    ax.axvline(1.0, color=RED, lw=2, ls=(0, (6, 4)), zorder=1)
    ax.axvspan(1.0, 1.16, color=RED, alpha=0.08, zorder=0)
    ax.text(1.08, 0.5, "above 2/λmax\nthe error grows,\nso the run\nnever finishes", transform=ax.get_xaxis_transform(), ha="center", va="center", fontsize=12, color=RED)
    ax.plot([f for f, _ in blown], [theory.max() * 1.15] * len(blown), "x", color=RED, ms=10, mew=2.4, zorder=4)
    xs = [f for f, t in measured if t]
    ys = [t for f, t in measured if t]
    ax.plot(xs, ys, "o", color=INK, ms=8, mec=PAPER, mew=1.3, zorder=4, label="gradient descent run on the data")
    ax.plot([best / limit], [measured[-1][1]], marker="*", color=INK, ms=17, mec=PAPER, zorder=5)
    ax.annotate(f"best step, 2/(λmax+λmin)\n{measured[-1][1]:,} steps", xy=(best / limit, measured[-1][1]), xytext=(0.52, 0.72), textcoords="axes fraction", ha="center",
                fontsize=12, color=INK, arrowprops={"arrowstyle": "-|>", "color": MUTED, "lw": 1.3, "shrinkB": 8})
    ax.set_yscale("log")
    ax.set_xlim(0, 1.16)
    ax.set_ylim(2200, theory.max() * 1.6)
    ax.set_yticks([3000, 10000, 30000, 100000])
    ax.set_yticklabels(["3,000", "10,000", "30,000", "100,000"])
    ax.minorticks_off()
    ax.set_xlabel("step size as a fraction of the limit 2/λmax", fontsize=12)
    ax.set_ylabel("steps (log scale)", fontsize=12)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper right", frameon=False, fontsize=12, bbox_to_anchor=(0.7, 1.0))
    style.save(fig, OUT / "gd-step-size-cliff.svg", "Steps needed against step size",
               "A curve of the steps gradient descent needs to cut the error a million-fold on the standardised diabetes data, against the step size as a fraction of the "
               "largest stable step. The curve falls steeply as the step grows, bottoms out at the best step, 2 over the sum of the largest and smallest curvature, which "
               "needs about three thousand steps, and then rises again until the limit, above which the error grows. Runs on the data fall on the curve.")
    return kappa, best / limit, measured


# ---- figure 3: steps by setup -------------------------------------------------------------------------------------------------------------------------------
def conditioning_ladder():
    probs = problems()
    factor = 1e6
    rows = []
    for name, (views, y) in probs.items():
        for unit, X in views.items():
            lo, hi = eig_range(X)
            kappa = hi / lo
            predicted = steps_to_shrink(kappa, factor)
            ran = None
            if predicted < 3e5:
                ran = measured_steps(X, y, 2.0 / (hi + lo), factor, int(predicted * 3) + 50)
            rows.append((name, unit, kappa, predicted, ran))
    fig = style.new_figure(7.4, 6.6)
    style.heading(fig, "Units decide how long the walk takes", "Steps to cut the error a million-fold at the best step size, by data and units for x")
    ax = fig.add_axes([0.35, 0.1, 0.61, 0.75])
    colours = {"As measured": RED, "Mean removed": AMBER, "Standardised": TEAL}
    ys, labels = [], []
    pos = 0
    for name in probs:
        for unit in ["As measured", "Mean removed", "Standardised"]:
            r = next(x for x in rows if x[0] == name and x[1] == unit)
            val = max(r[3], 1.0)
            ax.barh(pos, np.log10(val) + 0.0, color=colours[unit], height=0.72, zorder=3)
            ran = r[4]
            text = (f"{r[3]:,.0f}" if r[3] < 1e6 else f"{r[3]:.1e}".replace("e+0", "e").replace("e+", "e"))
            ax.text(np.log10(val) + 0.25, pos, text + ("" if ran is not None or r[3] >= 3e5 else ""), va="center", fontsize=12, color=INK)
            ys.append(pos)
            labels.append(f"{name}: {unit.lower()}")
            pos += 1
        pos += 0.6
    ax.set_yticks(ys)
    ax.set_yticklabels(labels, fontsize=12)
    ax.invert_yaxis()
    ax.set_xlim(0, 24)
    ax.set_xticks([0, 5, 10, 15, 20])
    ax.set_xticklabels(["1", "10⁵", "10¹⁰", "10¹⁵", "10²⁰"], fontsize=12)
    ax.set_xlabel("steps (log scale)", fontsize=12)
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    ax.spines["left"].set_visible(False)
    ax.tick_params(axis="y", length=0)
    style.save(fig, OUT / "gd-steps-by-units.svg", "Steps needed by data set and units",
               "A bar chart on a log scale of the steps gradient descent needs to cut the error a million-fold at the best step size, for four real data sets, each in three units "
               "for the features. Standardising always needs the fewest steps and measuring in raw units the most: for the diabetes data about three hundred million steps raw "
               "against about three thousand standardised, and for the Longley data about 10 to the 20 raw against about 90 thousand standardised.")
    return rows


# ---- figure 4: noise ---------------------------------------------------------------------------------------------------------------------------------------------
def sgd_curves(X, y, batch, eta0, decay, samples, rng):
    """Mini-batch SGD from zero weights; returns J - J* (exact, on all the data) after each epoch-fraction checkpoint."""
    n = len(y)
    H = hessian(X)
    w_star = np.linalg.lstsq(X, y, rcond=None)[0]
    A = H / 2
    w = np.zeros(X.shape[1])
    checkpoints = np.unique(np.round(np.geomspace(1, samples, 60)).astype(int))
    out, seen, step, c = [], 0, 0, 0
    while seen < samples:
        idx = rng.integers(0, n, size=batch)
        g = 2.0 * X[idx].T @ (X[idx] @ w - y[idx]) / batch
        w = w - (eta0 / (1.0 + decay * step)) * g
        step += 1
        seen += batch
        while c < len(checkpoints) and seen >= checkpoints[c]:
            d = w - w_star
            out.append((checkpoints[c], float(d @ A @ d)))
            c += 1
    return out


def noise_floor():
    views, y = problems()["Diabetes"]
    X = views["Standardised"]
    lo, hi = eig_range(X)
    runs = [
        ("one example per step, constant step", 1, 0.02, 0.0, RED),
        ("32 examples per step, constant step", 32, 0.02, 0.0, AMBER_TEXT),
        ("one example per step, step shrinking as 1/(1 + 0.01 t)", 1, 0.02, 0.01, TEAL),
    ]
    samples = 60000
    fig = style.new_figure(7.4, 6.0)
    style.heading(fig, "Constant steps leave a noise floor", "Error above the minimum against examples seen, standardised diabetes data")
    ax = fig.add_axes([0.14, 0.34, 0.82, 0.54])
    data = {}
    for label, batch, eta0, decay, colour in runs:
        curves = [sgd_curves(X, y, batch, eta0, decay, samples, np.random.default_rng(seed)) for seed in range(10)]
        xs = [p[0] for p in curves[0]]
        med = np.median([[p[1] for p in c] for c in curves], axis=0)
        data[label] = (xs, med)
        ax.plot(xs, med, color=colour, lw=2.4, label=label)
    # full-batch gradient descent at the same step, counted in examples (each step reads all 442 rows)
    n = len(y)
    H = hessian(X)
    b = 2.0 * X.T @ y / n
    w_star = np.linalg.lstsq(X, y, rcond=None)[0]
    A = H / 2
    w = np.zeros(X.shape[1])
    gxs, gys = [], []
    for t in range(1, int(samples / n) + 1):
        w = w - 0.02 * (H @ w - b)
        d = w - w_star
        gxs.append(t * n)
        gys.append(float(d @ A @ d))
    ax.plot(gxs, gys, color=INK, lw=2.4, ls=(0, (5, 3)), label="full-batch gradient descent (every step reads all 442 rows)")
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_xlabel("examples seen (log scale)", fontsize=12)
    ax.set_ylabel("error above the minimum (log)", fontsize=12)
    ax.grid(True)
    ax.set_axisbelow(True)
    handles, labels = ax.get_legend_handles_labels()
    fig.legend(handles, labels, loc="lower left", bbox_to_anchor=(0.04, 0.025), frameon=False, fontsize=12)
    style.save(fig, OUT / "sgd-noise-floor.svg", "Stochastic gradient descent and its noise floor",
               "Curves of the squared error above the minimum against the number of examples seen, on the standardised diabetes data. One example per step with a constant step "
               "falls fast and then stops at a noise floor. Thirty-two examples per step has a lower floor. Shrinking the step lets one example per step keep falling, and full-batch "
               "gradient descent is slower early on because each of its steps reads every row.")
    return data, (gxs, gys)


if __name__ == "__main__":
    only = set(sys.argv[1:])
    if not only or "units" in only:
        print("three_units left:", three_units())
    if not only or "cliff" in only:
        print("cliff:", step_size_cliff())
    if not only or "ladder" in only:
        for row in conditioning_ladder():
            print("ladder", row)
    if not only or "noise" in only:
        data, gd = noise_floor()
        for k, (xs, ys) in data.items():
            print("noise", k, "final", ys[-1], "at", xs[-1])
        print("noise full batch final", gd[1][-1])
