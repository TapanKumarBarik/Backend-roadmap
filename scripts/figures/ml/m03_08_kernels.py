"""Figures, and the data behind the lab, of content/ml/03-linear-models-and-svm/08-the-kernel-trick-and-rbf-svms.

The lesson's workflows (w1_breast.py, w2_scaling.py, w3_ladder.py) are run first; they write grid.json and scaling.json and their captured text outputs.
The numbers written on the pictures are read back from those outputs, and the pictures that fit a model here (the surfaces, the lab data) assert the
accuracies the lesson prints:

    python scripts/figures/ml/m03_08_kernels.py w1_breast.out.txt grid.json w2_scaling.out.txt scaling.json w3_ladder.out.txt

Needs numpy, matplotlib and scikit-learn.
"""
import json
import re
import sys
import warnings
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from matplotlib.colors import ListedColormap
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from style import AMBER, INK, MUTED, RED, SUBTLE

warnings.filterwarnings("ignore")
OUT = style.ROOT / "content/ml/03-linear-models-and-svm/08-the-kernel-trick-and-rbf-svms/images"
LAB = style.ROOT / "webapp/src/lib/play/ml/m3KernelSurfaceData.js"
style.setup()
BLUE = "#2b5f8a"
GREEN = "#3b7d4f"
FEATURES = ("mean radius", "mean concavity")


def two_features():
    data = load_breast_cancer()
    cols = [list(data.feature_names).index(f) for f in FEATURES]
    return data.data[:, cols], (data.target == 0).astype(int)


def surfaces(w3text):
    import matplotlib
    matplotlib.rcParams["savefig.dpi"] = 72  # the rasterised dots and regions of nine panels stay under the 200 KB the image rules allow
    X, y = two_features()
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
    sc = StandardScaler().fit(Xtr)
    Ztr, Zte = sc.transform(Xtr), sc.transform(Xte)
    gammas, cs = (0.1, 1.0, 100.0), (0.1, 1.0, 100.0)
    fig = style.new_figure(7.4, 7.7)
    style.heading(fig, "Gamma and C bend the boundary", "RBF SVM, mean radius and mean concavity, 426 training tumours")
    xx, yy = np.meshgrid(np.linspace(-2.4, 5.0, 150), np.linspace(-1.5, 5.0, 130))
    grid = np.c_[xx.ravel(), yy.ravel()]
    cmap = ListedColormap(["#cfe0ee", "#f2d3c9"])
    for r, c in enumerate(cs):
        for k, g in enumerate(gammas):
            ax = fig.add_axes([0.06 + k * 0.31, 0.64 - r * 0.275, 0.28, 0.215])
            m = SVC(kernel="rbf", C=c, gamma=g).fit(Ztr, ytr)
            ax.imshow(m.predict(grid).reshape(xx.shape), origin="lower", extent=(-2.4, 5.0, -1.5, 5.0), cmap=cmap, vmin=0, vmax=1, aspect="auto", interpolation="nearest")
            ax.set_xlim(-2.4, 5.0)
            ax.set_ylim(-1.5, 5.0)
            ax.scatter(Ztr[:, 0], Ztr[:, 1], c=np.where(ytr == 1, RED, BLUE), s=7, linewidths=0, alpha=0.85, rasterized=True)
            tr, te = m.score(Ztr, ytr), m.score(Zte, yte)
            if (g, c) == (100.0, 100.0):  # the one panel the lesson's Workflow 3 also prints
                want = re.search(r"RBF, C = 100, gamma = 100\s+train ([\d.]+)\s+test ([\d.]+)", w3text)
                assert abs(tr - float(want.group(1))) < 5e-5 and abs(te - float(want.group(2))) < 5e-5, (tr, te, want.groups())
            ax.set_xticks([])
            ax.set_yticks([])
            for s in ax.spines.values():
                s.set_visible(True)
                s.set_color(SUBTLE)
            ax.set_title(f"gamma {g:g}, C {c:g}", fontsize=11.5, pad=3, loc="left")
            ax.text(0.97, 0.04, f"train {tr:.3f}\ntest {te:.3f}", transform=ax.transAxes, ha="right", va="bottom", fontsize=10.5, color=INK,
                    bbox=dict(boxstyle="round,pad=0.2", facecolor="white", edgecolor="none", alpha=0.85))
    fig.text(0.04, 0.045, "Red: malignant. Blue: benign. Same 143 test tumours in every panel.", fontsize=11, color=MUTED)
    style.save(fig, OUT / "rbf-surfaces.svg", "Decision regions of an RBF SVM for three values of gamma and three of C",
               "A grid of nine scatter plots of 426 tumours with the predicted regions. Small gamma gives a smooth, nearly straight boundary; gamma 100 with C 100 fits every training tumour (train accuracy 1.000) and the test accuracy falls.")


def parse_grid(text):
    out = {}
    for m in re.finditer(r"^(scaled|unscaled)\s*: best cross-validated accuracy ([\d.]+) at C = 2\^(-?\d+), gamma = 2\^(-?\d+); test accuracy ([\d.]+); (\d+) of (\d+) cells within 1 point of the best; worst cell ([\d.]+)", text, flags=re.M):
        out[m.group(1)] = (float(m.group(2)), int(m.group(3)), int(m.group(4)), float(m.group(5)), int(m.group(6)), int(m.group(7)), float(m.group(8)))
    return out


def heatmaps(grid, text):
    want = parse_grid(text)
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "Scaling moves the good region", "5-fold cross-validated accuracy of an RBF SVM, 426 training tumours, 30 features")
    for k, key in enumerate(("unscaled", "scaled")):
        a = np.array(grid[key]["cv"])
        cv, lc, lg, test, near, total, worst = want[key]
        i, j = np.unravel_index(a.argmax(), a.shape)
        assert abs(a.max() - cv) < 5e-5 and grid["logg"][i] == lg and grid["logc"][j] == lc and a.size == total and int((a >= a.max() - 0.01).sum()) == near
        ax = fig.add_axes([0.1 + k * 0.46, 0.29, 0.4, 0.42])
        im = ax.imshow(a, origin="lower", cmap="Blues", vmin=0.6, vmax=1.0, aspect="auto")
        ax.plot([j], [i], marker="o", markersize=11, markerfacecolor="none", markeredgecolor=AMBER, markeredgewidth=2.5)
        ax.set_xticks(range(0, len(grid["logc"]), 2))
        ax.set_xticklabels([str(v) for v in grid["logc"][::2]], fontsize=11)
        ax.set_yticks(range(0, len(grid["logg"]), 2))
        ax.set_yticklabels([str(v) for v in grid["logg"][::2]], fontsize=11)
        ax.set_xlabel("log2 C", fontsize=11.5)
        if k == 0:
            ax.set_ylabel("log2 gamma", fontsize=11.5)
        ax.set_title(f"{key}: best {a.max():.3f}\n{near} of {total} cells within 1 point", fontsize=11.5, loc="left")
        for s in ax.spines.values():
            s.set_visible(True)
            s.set_color(SUBTLE)
    cax = fig.add_axes([0.1, 0.12, 0.8, 0.025])
    cb = fig.colorbar(im, cax=cax, orientation="horizontal")
    cb.set_label("cross-validated accuracy (0.6 or less is the same colour)", fontsize=10.5)
    cb.outline.set_edgecolor(SUBTLE)
    cb.ax.tick_params(labelsize=10.5)
    style.save(fig, OUT / "scaling-heatmaps.svg", "Cross-validated accuracy over a grid of C and gamma, without and with scaling",
               "Two heat maps over log2 C and log2 gamma. Unscaled: best " + f"{want['unscaled'][0]:.3f}, {want['unscaled'][4]} of {want['unscaled'][5]} cells within one point. Scaled: best {want['scaled'][0]:.3f}, {want['scaled'][4]} of {want['scaled'][5]} cells.")


def fit_time(scaling, text):
    rows = scaling["cov"]
    # the captured table is the source of every number on the picture
    for r in rows:
        m = re.search(rf"^\s*{r['n']}\s+([\d.]+)\s+([\d.]+)\s+(\d+) \(\s*(\d+)%\)", text, flags=re.M)
        assert abs(float(m.group(1)) - r["fit"]) < 0.006 and int(m.group(3)) == r["sv"], r
    n = np.array([r["n"] for r in rows], float)
    fit = np.array([r["fit"] for r in rows])
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "Doubling the data about quadruples the fit time", "RBF SVM on the first n rows of the Covertype data (54 columns), this machine")
    ax = fig.add_axes([0.11, 0.27, 0.84, 0.52])
    ax.loglog(n, fit, marker="o", color=BLUE, linewidth=2.6, markersize=7, label="fit time (s)")
    ax.loglog(n, [r["predict"] for r in rows], marker="s", color=AMBER, linewidth=2.0, markersize=6, label="predict 2,000 rows (s)")
    guide = fit[2] * (n / n[2]) ** 2
    ax.loglog(n, guide, color=SUBTLE, linewidth=1.5, linestyle=(0, (4, 3)), label="n squared, through n = 4,000")
    ax.set_xticks(n)
    ax.set_xticklabels([f"{int(v):,}" for v in n], fontsize=11)
    ax.minorticks_off()
    ax.set_xlabel("training rows n")
    ax.set_ylabel("seconds")
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.legend(loc="upper left", frameon=False, fontsize=11)
    last = rows[-1]
    fig.text(0.04, 0.115, f"At n = {last['n']:,} a fit takes {last['fit']:.1f} s and keeps {last['sv']:,} support vectors ({last['sv'] / last['n']:.0%} of the rows);", fontsize=11, color=MUTED)
    fig.text(0.04, 0.065, f"every prediction costs one kernel evaluation per support vector: {last['predict']:.1f} s for 2,000 rows.", fontsize=11, color=MUTED)
    style.save(fig, OUT / "fit-time-growth.svg", "Fit and predict time of an RBF SVM against the number of training rows",
               "A log-log plot from n = 1,000 to 32,000. Fit time grows from " + f"{rows[0]['fit']:.2f} s to {last['fit']:.1f} s, about four to five times per doubling, close to the dashed n-squared guide.")


def similarity():
    X, _ = two_features()
    Z = StandardScaler().fit_transform(X)
    rng = np.random.default_rng(0)
    idx = rng.choice(len(Z), 200, replace=False)
    d = np.sqrt(((Z[idx][:, None, :] - Z[idx][None, :, :]) ** 2).sum(-1))
    nn = np.sort(d + np.eye(len(idx)) * 1e9, axis=1)[:, 0]
    med_pair, med_nn = float(np.median(d[np.triu_indices(len(idx), 1)])), float(np.median(nn))
    fig = style.new_figure(7.4, 4.6)
    style.heading(fig, "The kernel is a similarity that dies with distance", "K(x, z) = exp(-gamma d^2), d = distance between two tumours (standardised)")
    ax = fig.add_axes([0.11, 0.27, 0.84, 0.52])
    dd = np.linspace(0, 3.2, 300)
    for g, c in ((0.1, SUBTLE), (1.0, BLUE), (10.0, AMBER), (100.0, RED)):
        ax.plot(dd, np.exp(-g * dd ** 2), color=c, linewidth=2.6, label=f"gamma {g:g}")
    ax.axvline(med_nn, color=INK, linewidth=1.3, linestyle=(0, (3, 3)))
    ax.axvline(med_pair, color=INK, linewidth=1.3, linestyle=(0, (1, 2)))
    ax.text(med_nn + 0.04, 0.55, f"median distance to the\nnearest tumour: {med_nn:.2f}", fontsize=10.5, color=INK, va="center", bbox=dict(boxstyle="round,pad=0.2", facecolor="white", edgecolor="none", alpha=0.85))
    ax.text(med_pair + 0.04, 0.9, f"median distance between\ntwo tumours: {med_pair:.2f}", fontsize=10.5, color=INK, va="center", bbox=dict(boxstyle="round,pad=0.2", facecolor="white", edgecolor="none", alpha=0.85))
    ax.set_xlim(0, 3.2)
    ax.set_ylim(-0.02, 1.04)
    ax.set_xlabel("distance d between two tumours")
    ax.set_ylabel("kernel value K")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper right", frameon=False, fontsize=11, bbox_to_anchor=(1.0, 0.7))
    fig.text(0.04, 0.115, "Gamma 100: similar only to the nearest few tumours. Gamma 0.1: similar to nearly everyone.", fontsize=10.5, color=MUTED)
    fig.text(0.04, 0.065, "Distances: 200 random tumours, mean radius and mean concavity, standardised.", fontsize=10.5, color=MUTED)
    style.save(fig, OUT / "rbf-similarity.svg", "The RBF kernel against distance for four values of gamma",
               f"Four curves of exp(-gamma d squared) for gamma 0.1, 1, 10 and 100, with the median nearest-neighbour distance {med_nn:.2f} and the median pairwise distance {med_pair:.2f} of 200 standardised tumours marked.")
    return med_nn, med_pair


def lab_data():
    """114 tumours (every fifth, from row 0) as the lab's training set, 455 others as its test set, and sixteen RBF models plus four linear ones fitted on them."""
    X, y = two_features()
    mu, sd = X.mean(0), X.std(0)
    Z = np.round((X - mu) / sd, 3)  # the coordinates the lab draws and the model sees are the same rounded numbers
    tr = np.arange(0, len(Z), 5)
    te = np.setdiff1d(np.arange(len(Z)), tr)
    gs, cs = (0.1, 1.0, 10.0, 100.0), (0.1, 1.0, 10.0, 100.0)
    models, linear = [], []
    probes = np.array([[-1.0, -1.0], [0.0, 0.0], [1.0, 2.0], [2.5, 3.0], [-0.5, 1.5]])
    for g in gs:
        for c in cs:
            m = SVC(kernel="rbf", C=c, gamma=g).fit(Z[tr], y[tr])
            sv = [[float(a), float(b), round(float(k), 5)] for (a, b), k in zip(m.support_vectors_, m.dual_coef_[0])]
            models.append({"g": g, "c": c, "b": round(float(m.intercept_[0]), 5), "sv": sv, "train": round(float(m.score(Z[tr], y[tr])), 4), "test": round(float(m.score(Z[te], y[te])), 4),
                           "probe": [round(float(v), 4) for v in m.decision_function(probes)]})
    for c in cs:
        m = SVC(kernel="linear", C=c).fit(Z[tr], y[tr])
        linear.append({"c": c, "w": [round(float(v), 5) for v in m.coef_[0]], "b": round(float(m.intercept_[0]), 5), "train": round(float(m.score(Z[tr], y[tr])), 4), "test": round(float(m.score(Z[te], y[te])), 4),
                       "probe": [round(float(v), 4) for v in m.decision_function(probes)]})
    pts = [[float(Z[i, 0]), float(Z[i, 1]), int(y[i])] for i in tr]
    lines = ["// Generated by scripts/figures/ml/m03_08_kernels.py: 114 real tumours (every fifth of the 569 breast cancer tumours, mean radius and mean concavity, standardised and rounded to 3 places)",
             "// and the support vectors of sixteen RBF SVMs and four linear SVMs fitted to them by scikit-learn. The lab only evaluates the kernel sums; nothing here fits a model.",
             f"export const FEATURES = {json.dumps(list(FEATURES))};",
             f"export const POINTS = {json.dumps(pts, separators=(',', ':'))}; // [x1, x2, 1 if malignant]",
             f"export const TEST_SIZE = {len(te)};",
             f"export const PROBES = {json.dumps(probes.tolist())};",
             f"export const GAMMAS = {json.dumps(gs)};",
             f"export const CS = {json.dumps(cs)};",
             "// RBF[i * 4 + j]: gamma GAMMAS[i], C CS[j]; sv rows are [x1, x2, dual coefficient (alpha times the label as -1 or +1)]; probe = scikit-learn's decision values at PROBES",
             f"export const RBF = {json.dumps(models, separators=(',', ':'))};",
             f"export const LINEAR = {json.dumps(linear, separators=(',', ':'))};"]
    LAB.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    return models, linear


if __name__ == "__main__":
    w1 = Path(sys.argv[1]).read_text(encoding="utf-8")
    grid = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
    w2 = Path(sys.argv[3]).read_text(encoding="utf-8")
    scaling = json.loads(Path(sys.argv[4]).read_text(encoding="utf-8"))
    w3 = Path(sys.argv[5]).read_text(encoding="utf-8")
    surfaces(w3)
    heatmaps(grid, w1)
    fit_time(scaling, w2)
    print("distances:", similarity())
    models, linear = lab_data()
    print("lab:", len(models), "RBF models,", len(linear), "linear; largest support-vector set", max(len(m["sv"]) for m in models))
    print(" ".join(f"g{m['g']:g}/C{m['c']:g}: {m['train']}/{m['test']}" for m in models), "| linear", [(m["train"], m["test"]) for m in linear])
