"""Figures of content/ml/02-math-for-machine-learning/01-norms-dot-products-and-cosine-similarity.

Needs numpy, matplotlib and scikit-learn. The numbers written on the pictures are read from the captured output of the lesson's programs, so the picture and the text
are the same run:

    python scripts/figures/ml/m02_01_norms.py p1_ladder.out.txt p2_digits.out.txt p4_concentration.out.txt
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from sklearn.datasets import load_iris
from style import AMBER, INK, MUTED, RED

OUT = style.ROOT / "content/ml/02-math-for-machine-learning/01-norms-dot-products-and-cosine-similarity/images"
style.setup()
BLUE = "#2b5f8a"
GREEN = "#3b7d4f"
GREY = "#b8c3cf"


def need(text, pattern):
    m = re.search(pattern, text)
    if not m:
        raise SystemExit(f"not found in the captured output: {pattern}")
    return m.groups()


def unit_balls(p1):
    text = Path(p1).read_text(encoding="utf-8")
    l1, l2, linf = [float(v) for v in need(text, r"versicolor\s+\(7\.0, 3\.2, 4\.7, 1\.4\)\s+L1 ([\d.]+)\s+L2 ([\d.]+)\s+Linf ([\d.]+)")]
    fig = style.new_figure(7.4, 5.4)
    style.heading(fig, "Three norms, three unit balls", "All points at distance 1 from the origin")
    ax = fig.add_axes([0.3, 0.3, 0.4, 0.52])
    t = np.linspace(0, 2 * np.pi, 400)
    ax.fill([1, 0, -1, 0, 1], [0, 1, 0, -1, 0], color=AMBER, alpha=0.18, zorder=1)
    ax.plot([1, 0, -1, 0, 1], [0, 1, 0, -1, 0], color=AMBER, linewidth=2.2, label="L1: |x| + |y| = 1", zorder=3)
    ax.plot(np.cos(t), np.sin(t), color=INK, linewidth=2.2, label="L2: x² + y² = 1", zorder=3)
    ax.plot([1, 1, -1, -1, 1], [1, -1, -1, 1, 1], color=BLUE, linewidth=2.2, label="L∞: max(|x|, |y|) = 1", zorder=3)
    s = np.linspace(-1, 1, 400)
    ax.plot(s, (1 - np.sqrt(np.abs(s))) ** 2, color=RED, linewidth=1.6, linestyle=(0, (4, 3)), zorder=2)
    ax.plot(s, -((1 - np.sqrt(np.abs(s))) ** 2), color=RED, linewidth=1.6, linestyle=(0, (4, 3)), label="p = 0.5 (not a norm)", zorder=2)
    ax.set_aspect("equal")
    ax.set_xlim(-1.35, 1.35)
    ax.set_ylim(-1.35, 1.35)
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.1), frameon=False, fontsize=12, ncol=2)
    fig.text(0.04, 0.095, f"The versicolor flower (7.0, 3.2, 4.7, 1.4) has L1 {l1:.1f}, L2 {l2:.2f}", fontsize=11.5, color=MUTED)
    fig.text(0.04, 0.05, f"and L∞ {linf:.1f}: always L∞ ≤ L2 ≤ L1.", fontsize=11.5, color=MUTED)
    style.save(fig, OUT / "unit-balls.svg", "The unit balls of the L1, L2 and infinity norms",
               f"Four curves in the plane: the L1 unit ball is a diamond, the L2 unit ball a circle, the infinity-norm unit ball a square, and the curve for p = 0.5 is a dashed star bent inwards, which is not a norm. The versicolor iris has L1 norm {l1:.1f}, L2 norm {l2:.2f} and infinity norm {linf:.1f}.")


def iris_cosines(p1):
    text = Path(p1).read_text(encoding="utf-8")
    cvs, cvi, cis = [float(need(text, pat)[0]) for pat in (r"versicolor \. setosa\s+= [\d.]+, cosine ([\d.]+)", r"versicolor \. virginica = [\d.]+, cosine ([\d.]+)", r"virginica\s+\. setosa\s+= [\d.]+, cosine ([\d.]+)")]
    smallest = float(need(text, r"smallest cosine between any two of the 150 flowers: ([\d.]+)")[0])
    X = load_iris().data
    U = X / np.linalg.norm(X, axis=1, keepdims=True)
    C = U @ U.T
    fig = style.new_figure(7.4, 5.6)
    style.heading(fig, "Cosine between all 150 irises", "Every measurement is positive, so every cosine is high")
    ax = fig.add_axes([0.1, 0.25, 0.48, 0.55])
    im = ax.imshow(C, cmap="YlOrBr", vmin=smallest, vmax=1, interpolation="nearest")
    for edge in (50, 100):
        ax.axhline(edge - 0.5, color=INK, linewidth=0.8)
        ax.axvline(edge - 0.5, color=INK, linewidth=0.8)
    ax.set_xticks([25, 75, 125])
    ax.set_xticklabels(["setosa", "versicolor", "virginica"], fontsize=11)
    ax.set_yticks([25, 75, 125])
    ax.set_yticklabels(["setosa", "versicolor", "virginica"], fontsize=11, rotation=90, va="center")
    ax.tick_params(length=0)
    for sp in ax.spines.values():
        sp.set_visible(False)
    cax = fig.add_axes([0.62, 0.25, 0.022, 0.55])
    cb = fig.colorbar(im, cax=cax)
    cb.set_label("cosine similarity")
    fig.text(0.77, 0.72, f"smallest cosine\nof all pairs:\n{smallest:.4f}", fontsize=12, color=INK, va="top")
    fig.text(0.04, 0.115, f"The three flowers of the lesson: versicolor-virginica {cvi:.4f},", fontsize=11, color=MUTED)
    fig.text(0.04, 0.065, f"versicolor-setosa {cvs:.4f}, virginica-setosa {cis:.4f}.", fontsize=11, color=MUTED)
    style.save(fig, OUT / "iris-cosine-heatmap.svg", "Cosine similarity between all 150 irises",
               f"A 150 by 150 heat map of the cosine similarity between iris flowers, grouped by species. Every value is between {smallest:.4f} and 1, because all measurements are positive; the species form only faint blocks.")


def digits(p2):
    text = Path(p2).read_text(encoding="utf-8")
    rows = {m[0]: (float(m[1]), float(m[2])) for m in re.findall(r"^(euclidean|manhattan|chebyshev|cosine)\s+([\d.]+)\s+([\d.]+)", text, re.M)}
    if len(rows) != 4:
        raise SystemExit("digits table not found")
    names = ["euclidean", "manhattan", "chebyshev", "cosine"]
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "Rescaling the images", "1-nearest-neighbour accuracy on 450 test digits")
    ax = fig.add_axes([0.1, 0.24, 0.86, 0.54])
    x = np.arange(4)
    ax.bar(x - 0.19, [rows[n][0] for n in names], 0.36, color=GREY, label="as scanned", zorder=3)
    ax.bar(x + 0.19, [rows[n][1] for n in names], 0.36, color=AMBER, label="scaled by 0.25 to 4", zorder=3)
    for i, n in enumerate(names):
        ax.text(i - 0.19, rows[n][0] + 0.004, f"{rows[n][0]:.3f}", ha="center", fontsize=11.5, color=INK)
        ax.text(i + 0.19, rows[n][1] + 0.004, f"{rows[n][1]:.3f}", ha="center", fontsize=11.5, color=INK)
    ax.set_xticks(x)
    ax.set_xticklabels(names)
    ax.set_ylim(0.8, 1.02)
    ax.set_ylabel("accuracy")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="lower left", frameon=False, fontsize=12, ncol=2, bbox_to_anchor=(0.0, -0.32))
    style.save(fig, OUT / "digits-rescaled.svg", "Nearest-neighbour accuracy on digits as scanned and rescaled",
               "Grouped bars for four distance measures. As scanned: " + ", ".join(f"{n} {rows[n][0]:.3f}" for n in names) + ". After scaling each test image by a random factor from 0.25 to 4: " + ", ".join(f"{n} {rows[n][1]:.3f}" for n in names) + ". Only cosine is unchanged.")


def concentration(p4):
    text = Path(p4).read_text(encoding="utf-8")
    sim = re.findall(r"^\s*(\d+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)$", text, re.M)
    real = re.findall(r"^\s*(\d+)\s+([\d.]+)\s+\(\d+ usable queries\)", text, re.M)
    if len(sim) != 4 or len(real) != 4:
        raise SystemExit("concentration tables not found")
    d = [int(r[0]) for r in sim]
    fig = style.new_figure(7.4, 5.4)
    style.heading(fig, "Distances bunch together as dimensions grow", "Relative contrast: (farthest - nearest) / nearest, from one query to 1,000 points")
    ax = fig.add_axes([0.12, 0.3, 0.84, 0.48])
    for col, name, color in ((1, "L1 (simulated)", AMBER), (2, "L2 (simulated)", INK), (3, "L∞ (simulated)", BLUE)):
        ax.plot(d, [float(r[col]) for r in sim], marker="o", color=color, label=name, linewidth=2, zorder=3)
    ax.plot([int(r[0]) for r in real], [float(r[1]) for r in real], marker="s", color=RED, linestyle=(0, (4, 3)), label="L2 on real digit pixels (k pixels)", linewidth=2, zorder=3)
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_xlabel("dimensions d (or pixels k)")
    ax.set_ylabel("relative contrast (log scale)")
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.legend(loc="lower left", frameon=False, fontsize=11.5, bbox_to_anchor=(0.0, -0.42), ncol=2)
    style.save(fig, OUT / "distance-concentration.svg", "Relative contrast of distances against dimension",
               f"Log-log lines: for points drawn uniformly in d dimensions the relative contrast of distances falls from {float(sim[0][2]):.1f} at d = 2 to {float(sim[3][2]):.3f} at d = 1000 for L2. For real digit pixels it falls from {float(real[0][1]):.1f} at 8 pixels to {float(real[3][1]):.1f} at 64.")


if __name__ == "__main__":
    if len(sys.argv) < 4:
        raise SystemExit(__doc__)
    unit_balls(sys.argv[1])
    iris_cosines(sys.argv[1])
    digits(sys.argv[2])
    concentration(sys.argv[3])
