"""Figures of content/ml/03-linear-models-and-svm/03-regularization-ridge-lasso-and-elasticnet.

Needs numpy, matplotlib, scikit-learn and statsmodels (the Longley data). Every number in a picture is computed here with the same calls as the lesson's workflows.
Convention (the lesson's): the objective is 1/(2n) |y - Xw|^2 + lambda (rho |w|_1 + (1 - rho)/2 |w|_2^2); scikit-learn's Lasso and ElasticNet alpha is this lambda and
Ridge's alpha is n times it.
"""
import sys
import warnings
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import statsmodels.api as sm
import style
from sklearn.datasets import load_diabetes
from sklearn.linear_model import ElasticNetCV, Lasso, LassoCV, LinearRegression, Ridge, RidgeCV, lasso_path
from sklearn.model_selection import KFold
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, SUBTLE

warnings.filterwarnings("ignore")
OUT = style.ROOT / "content/ml/03-linear-models-and-svm/03-regularization-ridge-lasso-and-elasticnet/images"
style.setup()
BLUE = "#2b5f8a"
TEAL = "#1d7f72"
PURPLE = "#7a4f9a"
GREY = "#6b7280"
PALETTE = [BLUE, TEAL, AMBER_TEXT, RED, PURPLE, GREY, "#b0792f", "#3f7d3a", "#c04f7a", "#4f6fc0"]


def longley():
    d = sm.datasets.longley.load_pandas()
    X, y = d.exog.to_numpy(float), d.endog.to_numpy(float)
    Z = (X - X.mean(0)) / X.std(0)
    return list(d.exog.columns), Z, (y - y.mean()) / y.std()


def diabetes():
    data = load_diabetes()
    n = len(data.target)
    return list(data.feature_names), data.data * np.sqrt(n), data.target.astype(float)


def ridge_coefs(Z, y, lams):
    n = len(y)
    return np.array([Ridge(alpha=n * lam).fit(Z, y).coef_ for lam in lams])


# ---- figure 1: the Longley paths -------------------------------------------------------------------------------------------------------------------------------
def longley_paths():
    names, Z, y = longley()
    lams = np.logspace(-3, 0.3, 120)
    ridge = ridge_coefs(Z, y, lams)
    alphas, coefs, _ = lasso_path(Z, y, alphas=lams[::-1], max_iter=200000, tol=1e-12)
    ols = LinearRegression().fit(Z, y).coef_
    short = {"GNPDEFL": "deflator", "GNP": "GNP", "UNEMP": "unemployed", "ARMED": "armed forces", "POP": "population", "YEAR": "year"}
    fig = style.new_figure(7.8, 4.9)
    style.heading(fig, "Six predictors that rise together", "Longley data, 16 years; dots at the left are least squares")
    for k, (ax, title) in enumerate(zip([fig.add_axes([0.075, 0.14, 0.4, 0.67]), fig.add_axes([0.575, 0.14, 0.4, 0.67])], ["ridge", "lasso"])):
        for j, nm in enumerate(names):
            if k == 0:
                ax.plot(lams, ridge[:, j], color=PALETTE[j], lw=2.2, label=short[nm])
            else:
                ax.plot(alphas, coefs[j], color=PALETTE[j], lw=2.2, label=short[nm])
            ax.plot([lams[0] * 0.8], [ols[j]], "o", color=PALETTE[j], ms=5, clip_on=False)
        ax.set_xscale("log")
        ax.set_xlim(lams[0] * 0.7, lams[-1])
        ax.set_ylim(-1.3, 2.7)
        ax.axhline(0, color=SUBTLE, lw=1.0)
        ax.set_title(title, fontsize=12, fontweight="bold", loc="left")
        ax.set_xlabel("penalty strength λ")
        ax.grid(True, axis="y")
        if k == 0:
            ax.set_ylabel("coefficient")
            ax.legend(loc="upper right", frameon=False, fontsize=11)
    style.save(fig, OUT / "reg-longley-paths.svg", "Ridge and lasso coefficient paths on the Longley data",
               "Two panels of coefficient paths against penalty strength for the six Longley predictors, with the least-squares values as dots at the left edge. Least squares gives a "
               "large positive weight to year and a negative one to GNP. Under ridge the weights shrink together and the GNP weight turns positive as soon as the penalty is on; "
               "under lasso the deflator, then population, then armed forces and unemployed reach exactly zero in turn, and GNP is the last to leave.")
    return ols


# ---- figure 2: diabetes paths and cross-validation -----------------------------------------------------------------------------------------------------
def diabetes_paths():
    names, X, y = diabetes()
    n = len(y)
    alphas = np.logspace(-3, 2, 51)
    cv = KFold(10, shuffle=True, random_state=0)
    lasso = LassoCV(alphas=alphas, cv=cv, max_iter=100000).fit(X, y)
    ridge = RidgeCV(alphas=alphas * n, cv=cv, alpha_per_target=False, store_cv_results=False)
    # ridge fold errors by hand, so the whole curve can be drawn
    ridge_mse = np.zeros((len(alphas), 10))
    for f, (a, b) in enumerate(cv.split(X)):
        for i, lam in enumerate(alphas):
            m = Ridge(alpha=n * lam).fit(X[a], y[a])
            ridge_mse[i, f] = np.mean((m.predict(X[b]) - y[b]) ** 2)
    lam_desc = lasso.alphas_
    mean, se = lasso.mse_path_.mean(1), lasso.mse_path_.std(1) / np.sqrt(10)
    i_best = int(np.argmin(mean))
    i_se = int(min(i for i in range(len(lam_desc)) if mean[i] <= mean[i_best] + se[i_best]))
    paths_alpha, paths, _ = lasso_path(X, y, alphas=lam_desc, max_iter=100000)
    r_paths = ridge_coefs(X, y, lam_desc)
    fig = style.new_figure(7.8, 5.6)
    style.heading(fig, "Diabetes, ten measurements: paths and error", "Dashed: best λ (grey) and the one-standard-error λ (red)")
    a1 = fig.add_axes([0.1, 0.55, 0.38, 0.26])
    a2 = fig.add_axes([0.6, 0.55, 0.38, 0.26])
    a3 = fig.add_axes([0.1, 0.1, 0.88, 0.3])
    for ax, M, title in ((a1, r_paths.T, "ridge"), (a2, paths, "lasso")):
        for j, nm in enumerate(names):
            ax.plot(lam_desc, M[j], color=PALETTE[j], lw=1.9, label=nm)
        ax.set_xscale("log")
        ax.axhline(0, color=SUBTLE, lw=1.0)
        ax.set_ylim(-45, 40)
        ax.set_title(title, fontsize=12, fontweight="bold", loc="left")
        ax.axvline(lam_desc[i_best], color=MUTED, lw=1.1, ls=(0, (5, 4)))
        ax.axvline(lam_desc[i_se], color=RED, lw=1.1, ls=(0, (5, 4)))
        ax.set_xticklabels([])
        ax.minorticks_off()
    a1.set_ylabel("coefficient")
    h, l = a1.get_legend_handles_labels()
    fig.legend(h, l, loc="upper left", bbox_to_anchor=(0.04, 0.905), frameon=False, fontsize=10, ncol=10, columnspacing=0.9, handlelength=1.0, handletextpad=0.4)
    a3.plot(lam_desc, np.sqrt(mean), color=TEAL, lw=2.4, label="lasso")
    a3.fill_between(lam_desc, np.sqrt(mean - se), np.sqrt(mean + se), color=TEAL, alpha=0.15, linewidth=0)
    r_mean = ridge_mse.mean(1)[np.argsort(-alphas)]
    a3.plot(lam_desc, np.sqrt(r_mean), color=AMBER_TEXT, lw=2.4, label="ridge")
    a3.axhline(float(np.sqrt(np.mean([np.mean((LinearRegression().fit(X[a], y[a]).predict(X[b]) - y[b]) ** 2) for a, b in cv.split(X)]))), color=BLUE, lw=1.5, ls=(0, (2, 3)), label="least squares")
    a3.axvline(lam_desc[i_best], color=MUTED, lw=1.1, ls=(0, (5, 4)))
    a3.axvline(lam_desc[i_se], color=RED, lw=1.1, ls=(0, (5, 4)))
    a3.set_xscale("log")
    a3.set_xlabel("penalty strength λ")
    a3.set_ylabel("CV RMSE")
    a3.set_ylim(52, 72)
    a3.grid(True, axis="y")
    a3.minorticks_off()
    a3.legend(loc="upper left", frameon=False, fontsize=11)
    style.save(fig, OUT / "reg-diabetes-paths.svg", "Ridge and lasso paths and the cross-validated error on the diabetes data",
               "Top: coefficient paths against penalty strength for ten diabetes measurements, ridge on the left and lasso on the right. Ridge shrinks every weight smoothly; lasso "
               "sets weights to exactly zero one after another as the penalty grows. Bottom: the 10-fold cross-validated RMSE of lasso and ridge against penalty strength, with the "
               "least-squares error as a dotted line. The error is flat across a wide range of small penalties, rises slowly, and at the highest penalties both models predict the mean.")
    return float(lam_desc[i_best]), float(lam_desc[i_se])


# ---- figure 3: geometry ----------------------------------------------------------------------------------------------------------------------------------------
def geometry():
    names, X, y = diabetes()
    cols = [names.index("bmi"), names.index("age")]
    Z = X[:, cols]
    yc = y - y.mean()
    n = len(y)
    ols = LinearRegression().fit(Z, yc).coef_
    G = Z.T @ Z / n
    ridge_target = 0.55 * np.linalg.norm(ols)
    lo, hi = 0.0, 50.0
    for _ in range(80):
        mid = (lo + hi) / 2
        w = Ridge(alpha=n * mid, fit_intercept=False).fit(Z, yc).coef_
        lo, hi = (mid, hi) if np.linalg.norm(w) > ridge_target else (lo, mid)
    w_ridge = Ridge(alpha=n * lo, fit_intercept=False).fit(Z, yc).coef_
    t1 = 0.55 * np.abs(ols).sum()
    lo, hi = 1e-6, 50.0
    for _ in range(80):
        mid = (lo + hi) / 2
        w = Lasso(alpha=mid, fit_intercept=False, tol=1e-14, max_iter=100000).fit(Z, yc).coef_
        lo, hi = (lo, mid) if np.abs(w).sum() < t1 else (mid, hi)
    w_lasso = Lasso(alpha=hi, fit_intercept=False, tol=1e-14, max_iter=100000).fit(Z, yc).coef_
    g = np.linspace(-6, 36, 300)
    b1, b2 = np.meshgrid(g, np.linspace(-14, 14, 300))
    d1, d2 = b1 - ols[0], b2 - ols[1]
    rss = G[0, 0] * d1**2 + 2 * G[0, 1] * d1 * d2 + G[1, 1] * d2**2
    fig = style.new_figure(7.8, 4.7)
    style.heading(fig, "Why the lasso lands on an axis", "Diabetes: body-mass index and age; cross = least squares")
    for ax, title, w, kind in ((fig.add_axes([0.1, 0.14, 0.38, 0.67]), "ridge: |w|₂ at most r", w_ridge, "l2"), (fig.add_axes([0.6, 0.14, 0.38, 0.67]), "lasso: |w|₁ at most t", w_lasso, "l1")):
        levels = [float(np.sum(G * np.outer(w - ols, w - ols))) * k for k in (0.4, 1.0, 2.2, 4.5)]
        ax.contour(b1, b2, rss, levels=sorted(levels), colors=[SUBTLE], linewidths=1.2)
        if kind == "l2":
            th = np.linspace(0, 2 * np.pi, 300)
            ax.fill(ridge_target * np.cos(th), ridge_target * np.sin(th), color=TEAL, alpha=0.16, lw=0)
            ax.plot(ridge_target * np.cos(th), ridge_target * np.sin(th), color=TEAL, lw=2.0)
        else:
            ax.fill([t1, 0, -t1, 0], [0, t1, 0, -t1], color=AMBER, alpha=0.2, lw=0)
            ax.plot([t1, 0, -t1, 0, t1], [0, t1, 0, -t1, 0], color=AMBER_TEXT, lw=2.0)
        ax.plot(*ols, "x", color=INK, ms=9, mew=2.2)
        ax.plot(*w, "o", color=RED, ms=9, mec=PAPER, mew=1.5, zorder=5)
        ax.annotate(f"w = ({w[0]:.1f}, {w[1]:.1f})", xy=w, xytext=(0.3, 0.12), textcoords="axes fraction", fontsize=11, color=RED, arrowprops={"arrowstyle": "-", "color": RED, "lw": 1.0})
        ax.axhline(0, color=CARD_EDGE, lw=1.2)
        ax.axvline(0, color=CARD_EDGE, lw=1.2)
        ax.set_xlim(-6, 36)
        ax.set_ylim(-14, 14)
        ax.set_title(title, fontsize=12, fontweight="bold", loc="left")
        ax.set_xlabel("weight of body-mass index")
        ax.set_ylabel("weight of age" if kind == "l2" else "")
    style.save(fig, OUT / "reg-geometry.svg", "Ridge and lasso constraint regions with the squared-error contours",
               "Two panels in the plane of two weights, the body-mass index weight across and the age weight up, with elliptical contours of squared error around the least-squares "
               "point. In the ridge panel the allowed region is a disc and the solution touches it at a point where both weights are non-zero. In the lasso panel the region is a "
               "diamond and the ellipse first touches it at a corner on the horizontal axis, where the age weight is exactly zero.")
    return w_ridge, w_lasso, ols


# ---- figure 4: noise columns -----------------------------------------------------------------------------------------------------------------------------------
def noise_columns():
    names, X, y = diabetes()
    N = len(y)
    noise = np.random.default_rng(0).standard_normal((N, 40))
    X50 = np.hstack([X, noise])
    alphas = np.logspace(-3, 2, 51)
    sizes = [60, 100, 200, 350]
    res = {k: [] for k in ("least squares", "ridge", "lasso")}
    for n_train in sizes:
        out = {k: [] for k in res}
        for seed in range(30):
            idx = np.random.default_rng(seed).permutation(N)
            a, b = idx[:n_train], idx[n_train:]
            for k, m in (("least squares", LinearRegression()), ("ridge", RidgeCV(alphas=alphas * n_train, cv=5)), ("lasso", LassoCV(alphas=alphas, cv=5, max_iter=50000))):
                out[k].append(np.sqrt(np.mean((m.fit(X50[a], y[a]).predict(X50[b]) - y[b]) ** 2)))
        for k in res:
            res[k].append(float(np.mean(out[k])))
    fig = style.new_figure(7.4, 4.7)
    style.heading(fig, "Fifty columns, ten of them real", "Diabetes plus 40 noise columns; held-out error, mean of 30 splits")
    ax = fig.add_axes([0.1, 0.14, 0.86, 0.66])
    for (k, v), colour in zip(res.items(), [BLUE, AMBER_TEXT, TEAL]):
        ax.plot(sizes, v, "-o", color=colour, lw=2.4, ms=6, label=k)
        ax.annotate(f"{v[0]:.0f}", (sizes[0], v[0]), xytext=(8, 5 if k != "lasso" else -15), textcoords="offset points", fontsize=11, color=colour)
    ax.set_xscale("log")
    ax.set_xticks(sizes)
    ax.set_xticklabels([str(s) for s in sizes])
    ax.minorticks_off()
    ax.set_xlabel("patients used for fitting")
    ax.set_ylabel("RMSE on the others")
    ax.set_ylim(52, 142)
    ax.grid(True, axis="y")
    ax.legend(loc="upper right", frameon=False, fontsize=12)
    style.save(fig, OUT / "reg-noise-columns.svg", "Held-out error of least squares, ridge and lasso with 40 extra noise columns",
               "Three lines of held-out RMSE against the number of patients used for fitting, for least squares, ridge and lasso on the diabetes data with forty noise columns added. "
               "With 60 patients least squares is above 130 and ridge and lasso are near 60; with 350 patients the three come close, least squares at about 59, ridge 58 and lasso 56.")
    return res


if __name__ == "__main__":
    print("longley ols:", np.round(longley_paths(), 3))
    print("diabetes best / one-se lambda:", diabetes_paths())
    wr, wl, o = geometry()
    print("geometry ols", np.round(o, 2), "ridge", np.round(wr, 2), "lasso", np.round(wl, 2))
    print("noise:", {k: [round(x, 2) for x in v] for k, v in noise_columns().items()})
