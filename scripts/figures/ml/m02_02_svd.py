"""Figures of content/ml/02-math-for-machine-learning/02-eigenvalues-eigenvectors-and-svd, and the data file of its lab.

Needs numpy, matplotlib and scikit-learn. The numbers written on the pictures are read from the captured output of the lesson's programs, so the picture and the text
are the same run:

    python scripts/figures/ml/m02_02_svd.py p1_ladder.out.txt p2_svd.out.txt p3_longley.out.txt p4_image.out.txt

    python scripts/figures/ml/m02_02_svd.py --lab-data     (writes webapp/src/lib/play/ml/m2SvdDigits.js: the SVD of the first image of each digit)
"""
import json
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from sklearn.datasets import load_digits, load_iris
from style import AMBER, INK, MUTED, RED

OUT = style.ROOT / "content/ml/02-math-for-machine-learning/02-eigenvalues-eigenvectors-and-svd/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"


def need(text, pattern):
    m = re.search(pattern, text)
    if not m:
        raise SystemExit(f"not found in the captured output: {pattern}")
    return m.groups()


def first_images():
    d = load_digits()
    return d, [int(np.flatnonzero(d.target == k)[0]) for k in range(10)]


def lab_data():
    d, first = first_images()
    items = []
    for k in range(10):
        img = d.images[first[k]]
        U, s, Vt = np.linalg.svd(img)
        items.append({"digit": k, "image": img.astype(int).tolist(), "u": np.round(U, 6).tolist(), "s": np.round(s, 6).tolist(), "vt": np.round(Vt, 6).tolist()})
    path = style.ROOT / "webapp/src/lib/play/ml/m2SvdDigits.js"
    text = ("/** The first image of each digit in scikit-learn's digits data (the UCI optical recognition set), 8 by 8 pixels with 16 grey levels, and its SVD, image = u diag(s) vt.\n"
            " *  Written by scripts/figures/ml/m02_02_svd.py --lab-data; do not edit by hand. */\n"
            "export const DIGITS = " + json.dumps(items, separators=(",", ":")) + ";\n")
    path.write_text(text, encoding="utf-8", newline="\n")
    print(f"wrote {path.relative_to(style.ROOT)}  {path.stat().st_size / 1024:.0f} KB")


def petals(p1):
    text = Path(p1).read_text(encoding="utf-8")
    lam1, lam2 = [float(v) for v in need(text, r"eigenvalues ([\d.]+) and ([\d.]+)")]
    share = float(need(text, r"larger one carries ([\d.]+) of the total variance")[0])
    X = load_iris().data[:, 2:4]
    Xc = X - X.mean(axis=0)
    C = np.cov(Xc.T)
    vals, vecs = np.linalg.eigh(C)
    vals, vecs = vals[::-1], vecs[:, ::-1]
    vecs = vecs * np.where(vecs[0] < 0, -1.0, 1.0)
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "The two directions of the petals", "Eigenvectors of the covariance matrix, drawn at one standard deviation")
    ax = fig.add_axes([0.1, 0.2, 0.62, 0.55])
    ax.scatter(Xc[:, 0], Xc[:, 1], s=14, color=GREY, linewidths=0, zorder=3)
    t = np.linspace(0, 2 * np.pi, 200)
    ell = vecs @ (np.sqrt(vals)[:, None] * np.vstack([np.cos(t), np.sin(t)]))
    ax.plot(ell[0], ell[1], color=INK, linewidth=1.2, zorder=4)
    for i, color in enumerate((AMBER, RED)):
        v = vecs[:, i] * np.sqrt(vals[i])
        ax.annotate("", xy=(v[0], v[1]), xytext=(0, 0), arrowprops=dict(arrowstyle="-|>", color=color, linewidth=2.4), zorder=5)
    ax.set_xlabel("petal length minus its mean (cm)")
    ax.set_ylabel("petal width minus its mean (cm)")
    ax.set_aspect("equal")
    ax.grid(True)
    ax.set_axisbelow(True)
    fig.text(0.76, 0.66, f"eigenvalue {lam1:.4f}\n(amber, long)\nshare {share:.4f}", fontsize=12, color=INK, va="top")
    fig.text(0.76, 0.44, f"eigenvalue {lam2:.4f}\n(red, short)", fontsize=12, color=INK, va="top")
    style.save(fig, OUT / "petal-eigenvectors.svg", "Eigenvectors of the iris petal covariance matrix",
               f"Scatter of the centred iris petal length and width with the covariance ellipse and its two eigenvectors, scaled by the square roots of the eigenvalues {lam1:.4f} and {lam2:.4f}. The long axis carries {share:.4f} of the total variance.")


def scree(p2):
    text = Path(p2).read_text(encoding="utf-8")
    k90, k95, k99 = [int(need(text, rf"with at least {p}% of the energy: (\d+)")[0]) for p in (90, 95, 99)]
    D = load_digits().data
    s = np.linalg.svd(D - D.mean(axis=0), compute_uv=False)
    energy = np.cumsum(s ** 2) / (s ** 2).sum()
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "How many directions do the digits need?", "Singular values of the 1,797 by 64 matrix of digit images (centred)")
    ax = fig.add_axes([0.1, 0.24, 0.8, 0.54])
    k = np.arange(1, 65)
    ax.bar(k, s, color=GREY, zorder=3, label="singular value")
    ax.set_xlabel("direction k")
    ax.set_ylabel("singular value")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax2 = ax.twinx()
    ax2.plot(k, energy, color=AMBER, linewidth=2.4, zorder=4, label="cumulative energy")
    for kk, lab in ((k90, "90%"), (k95, "95%"), (k99, "99%")):
        ax2.scatter([kk], [energy[kk - 1]], color=INK, s=34, zorder=5)
        ax2.annotate(f"{lab}: k = {kk}", (kk, energy[kk - 1]), textcoords="offset points", xytext=(8, -14), fontsize=12, color=INK)
    ax2.set_ylim(0, 1.05)
    ax2.set_ylabel("cumulative energy")
    ax2.spines["right"].set_visible(True)
    fig.text(0.1, 0.105, "Energy is the sum of squared singular values.", fontsize=11.5, color=MUTED)
    fig.text(0.1, 0.06, "The last three directions are 0: three pixels are always 0.", fontsize=11.5, color=MUTED)
    style.save(fig, OUT / "digits-scree.svg", "Singular values and cumulative energy of the digit images",
               f"Bars of the 64 singular values of the centred digits matrix, falling from about {s[0]:.0f}, and a line of cumulative energy that reaches 90% at k = {k90}, 95% at k = {k95} and 99% at k = {k99}.")


def rank_k(p4):
    text = Path(p4).read_text(encoding="utf-8")
    errs = {int(m[0]): float(m[1]) for m in re.findall(r"^\s*(\d)\s+[\d.]+\s+([\d.]+)\s+\d+$", text, re.M)}
    d, first = first_images()
    img = d.images[first[8]]
    U, s, Vt = np.linalg.svd(img)
    shown = [1, 2, 3, 5]
    fig = style.new_figure(7.4, 4.0)
    style.heading(fig, "One digit rebuilt from a few rank-1 pieces", "The first 8 in the data, 8 by 8 pixels")
    panels = [("original", img)] + [(f"rank {k}", (U[:, :k] * s[:k]) @ Vt[:k]) for k in shown]
    for i, (name, m) in enumerate(panels):
        ax = fig.add_axes([0.035 + i * 0.19, 0.2, 0.17, 0.5])
        ax.imshow(m, cmap="YlOrBr", vmin=0, vmax=16, interpolation="nearest")
        ax.set_xticks([])
        ax.set_yticks([])
        for sp in ax.spines.values():
            sp.set_visible(False)
        ax.set_title(name, fontsize=12, pad=4)
        err = "" if i == 0 else f"error {errs[shown[i - 1]]:.4f}"
        ax.set_xlabel(err, fontsize=12, color=MUTED)
    style.save(fig, OUT / "digit-rank-k.svg", "A digit image rebuilt at ranks 1, 2, 3 and 5",
               "The original 8 by 8 image of an 8 and its copies of rank 1, 2, 3 and 5, with relative errors " + ", ".join(f"{errs[k]:.4f}" for k in shown) + ". The rank 5 copy is almost indistinguishable from the original.")


def longley(p3):
    text = Path(p3).read_text(encoding="utf-8")
    block = text.split("correct significant digits")[1]
    rows = re.findall(r"^(\w+)\s+([\d.]+)\s+([\d.]+)$", block, re.M)
    cond_x, cond_xtx = [float(v) for v in need(text, r"condition number of X: ([\d.e+]+); of X\^T X: ([\d.e+]+)")]
    if len(rows) != 7:
        raise SystemExit("longley table not found")
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "Normal equations against SVD on Longley's data", f"Condition number of X {cond_x:.2e}; of X^T X {cond_xtx:.2e}")
    ax = fig.add_axes([0.1, 0.26, 0.86, 0.52])
    x = np.arange(len(rows))
    ax.bar(x - 0.19, [float(r[1]) for r in rows], 0.36, color=AMBER, label="normal equations", zorder=3)
    ax.bar(x + 0.19, [float(r[2]) for r in rows], 0.36, color=BLUE, label="SVD (lstsq)", zorder=3)
    ax.set_xticks(x)
    ax.set_xticklabels([r[0] for r in rows], fontsize=11)
    ax.set_ylabel("correct digits")
    ax.set_ylim(0, 16)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="lower left", frameon=False, fontsize=12, ncol=2, bbox_to_anchor=(0.0, -0.22))
    style.save(fig, OUT / "longley-digits.svg", "Correct digits of the Longley coefficients, two methods",
               "Grouped bars of the correct significant digits of each of the seven Longley regression coefficients: " + "; ".join(f"{r[0]} {r[1]} (normal equations) and {r[2]} (SVD)" for r in rows) + ".")


if __name__ == "__main__":
    if "--lab-data" in sys.argv:
        lab_data()
    elif len(sys.argv) >= 5:
        petals(sys.argv[1])
        scree(sys.argv[2])
        longley(sys.argv[3])
        rank_k(sys.argv[4])
    else:
        raise SystemExit(__doc__)
