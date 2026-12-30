"""Figures of content/ml/05-feature-engineering-and-feature-stores/02-high-cardinality-categoricals-and-interaction-features.

Needs numpy, pandas, matplotlib and scikit-learn. The pictures are drawn from the numbers the lesson's programs printed: pass the folder that holds the captured
outputs (p05_leak.out.txt, p06_smoothing.out.txt, p10_interactions.out.txt). The long-tail picture recomputes the constructed table (the generator below is the
lesson's orders.py) and checks the count of ZIP codes against the lesson's output (p03_one_hot_cost.out.txt).

    python scripts/figures/ml/m05_02_high_cardinality_interactions.py <folder with the .out.txt files>
"""
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from sklearn.model_selection import train_test_split
from style import AMBER, AMBER_TEXT, INK, MUTED, RED, SUBTLE

OUT = style.ROOT / "content/ml/05-feature-engineering-and-feature-stores/02-high-cardinality-categoricals-and-interaction-features/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"
N_ZIPS, N_CUSTOMERS = 1500, 3000


def make_orders(n=12000, seed=0):
    """The lesson's orders.py, unchanged: a constructed (synthetic) table of delivery orders."""
    rng = np.random.default_rng(seed)
    zip_ids = np.array([f"Z{i:04d}" for i in range(N_ZIPS)])
    busy = 1.0 / np.arange(1, N_ZIPS + 1) ** 0.8
    zip_code = rng.choice(zip_ids, n, p=busy / busy.sum())
    effect = np.random.default_rng(99).normal(0, 0.9, N_ZIPS)
    effect[:30] += 0.8
    effect_of = dict(zip(zip_ids, effect))
    customer = rng.choice([f"C{i:04d}" for i in range(N_CUSTOMERS)], n)
    weight = rng.gamma(2.0, 2.0, n).round(1)
    distance = rng.gamma(3.0, 4.0, n).round(1)
    logit = -1.4 + 0.10 * weight + 0.04 * distance + np.array([effect_of[z] for z in zip_code])
    late = (rng.random(n) < 1 / (1 + np.exp(-logit))).astype(int)
    return pd.DataFrame({"zip": zip_code, "customer": customer, "weight_kg": weight, "distance_km": distance}), pd.Series(late, name="late")


def read(folder, name):
    return (Path(folder) / name).read_text(encoding="utf-8")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_tail(folder):
    X, y = make_orders()
    X_train, _, y_train, _ = train_test_split(X, y, test_size=0.25, stratify=y, random_state=0)
    counts = X_train["zip"].value_counts().to_numpy()
    assert f"distinct ZIP codes in them {len(counts)}" in read(folder, "p03_one_hot_cost.out.txt"), "the figure no longer matches p03_one_hot_cost.out.txt"
    few = int((counts <= 3).sum())
    fig = style.new_figure(7.4, 5.4)
    style.heading(fig, "A long tail: most ZIP codes are seen a handful of times", f"{len(counts):,} ZIP codes in 9,000 training orders, busiest first.")
    ax = fig.add_axes([0.12, 0.15, 0.84, 0.64])
    rank = np.arange(1, len(counts) + 1)
    keep = np.r_[True, counts[1:] != counts[:-1]]                     # runs of equal counts collapse to one corner, so the file stays small
    r, c = rank[keep], counts[keep]
    ax.fill_between(r, c, 0.8, step="post", color=GREY, linewidth=0, zorder=2)
    tail = c <= 3
    ax.fill_between(np.r_[r[tail], len(counts) + 1], np.r_[c[tail], c[tail][-1]], 0.8, step="post", color=AMBER, linewidth=0, zorder=3)
    ax.set_yscale("log")
    ax.set_ylim(0.8, 1000)
    ax.set_xlim(0, len(counts))
    ax.set_yticks([1, 10, 100, 1000])
    ax.set_yticklabels(["1", "10", "100", "1,000"])
    ax.set_xlabel("ZIP codes, from the most orders to the fewest")
    ax.set_ylabel("orders in the training rows")
    ax.text(len(counts) * 0.97, 55, f"{few:,} ZIP codes have 3 orders or fewer\n(amber): a one-hot weight for each\nis learned from 1 to 3 rows", ha="right", va="center", fontsize=12, color=AMBER_TEXT)
    ax.text(len(counts) * 0.02, 2.2, f"busiest ZIP: {counts[0]:,} orders", fontsize=12, color=MUTED, va="center")
    style.save(fig, OUT / "long-tail-of-zip-codes.svg", "Rows per ZIP code, sorted: a few busy ZIP codes and a long tail of rare ones",
               f"A bar chart on a log scale of the number of training orders for each of {len(counts):,} constructed ZIP codes, sorted from the busiest ({counts[0]:,} orders) to the quietest. "
               f"The tail where a ZIP code has 3 orders or fewer is shaded amber and holds {few:,} ZIP codes, so a one-hot column for each would be learned from one to three rows.")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_leak(folder):
    text = read(folder, "p05_leak.out.txt")
    base = float(re.search(r"numbers only, test AUC: ([\d.]+)", text).group(1))
    rows = {}
    for column in ("zip", "customer"):
        m = re.search(rf"^{column}\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)$", text, flags=re.M)
        rows[column] = tuple(float(v) for v in m.groups())
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "The same encoder, fitted on all rows or inside the folds", "Cross-validated AUC of a model that uses the encoded column.")
    ax = fig.add_axes([0.20, 0.17, 0.74, 0.62])
    ax.axvline(base, color=MUTED, linewidth=1.2, linestyle=(0, (4, 3)), zorder=1)
    ax.text(base + 0.004, 0.5, "numbers only,\ntest AUC", fontsize=12, color=MUTED, va="center")
    labels = {"zip": "ZIP code\n(a real effect)", "customer": "customer id\n(no effect at all)"}
    for row, column in enumerate(("zip", "customer")):
        first, folds, truth = rows[column]
        ax.plot([folds, first], [row, row], color=RED, linewidth=2.2, zorder=2, alpha=0.5)
        ax.scatter([first], [row], s=120, color=RED, zorder=4, linewidths=0, label="encoded from all rows first" if row == 0 else None)
        ax.scatter([folds], [row], s=120, color=BLUE, zorder=4, linewidths=0, label="encoded inside the folds" if row == 0 else None)
        ax.scatter([truth], [row], s=120, marker="D", color=INK, zorder=5, linewidths=0, label="test rows: the truth" if row == 0 else None)
        ax.text(first + 0.006, row + 0.22, f"{first:.2f}", color=RED, fontsize=12, ha="left", va="center")
    ax.set_yticks([0, 1])
    ax.set_yticklabels([labels["zip"], labels["customer"]])
    ax.set_ylim(-0.6, 2.4)
    ax.set_xlim(0.5, 0.86)
    ax.set_xlabel("AUC (0.5 is a coin flip)")
    ax.legend(loc="upper right", bbox_to_anchor=(1.0, 1.0), frameon=False, fontsize=11)
    z, c = rows["zip"], rows["customer"]
    style.save(fig, OUT / "leak-measured.svg", "Target encoding fitted on all rows first inflates the cross-validated score; inside the folds it matches the test rows",
               f"A dot plot with two rows. For the ZIP code column, which has a real effect, encoding from all rows first gives a cross-validated AUC of {z[0]:.2f}, inside the folds {z[1]:.2f}, "
               f"and the test rows give {z[2]:.2f}. For the customer id column, which has no effect on the outcome, encoding from all rows first gives {c[0]:.2f}, inside the folds {c[1]:.2f}, "
               f"and the test rows {c[2]:.2f}; a dashed line marks the {base:.2f} that the two numeric columns alone reach.")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_smoothing(folder):
    text = read(folder, "p06_smoothing.out.txt")
    prior = float(re.search(r"overall late rate in the training rows: ([\d.]+)", text).group(1))
    sweep = [(int(m), float(v)) for m, v in re.findall(r"^\s*(\d+)\s+(0\.\d{4})$", text, flags=re.M)]
    assert len(sweep) == 9, sweep
    fig = style.new_figure(7.4, 7.2)
    style.heading(fig, "Smoothing pulls rare ZIP codes toward the overall rate", "encoded value = (late orders + m x overall rate) / (orders + m)")
    ax = fig.add_axes([0.12, 0.54, 0.84, 0.27])
    n = np.arange(1, 101)
    for m, colour in ((1, BLUE), (10, AMBER), (100, RED)):
        ax.plot(n, (n * 1.0 + m * prior) / (n + m), color=colour, linewidth=2.4, zorder=3)
        if m == 100:
            ax.text(95, (100 + m * prior) / (100 + m) - 0.03, f"m = {m}", color=colour, fontsize=12, va="top", ha="right")
        else:
            ax.text(1.06, (1 + m * prior) / (1 + m) + 0.02, f"m = {m}", color=colour if colour != AMBER else AMBER_TEXT, fontsize=12, va="bottom", ha="left")
    ax.axhline(1.0, color=MUTED, linewidth=1.1, linestyle=(0, (4, 3)))
    ax.axhline(prior, color=MUTED, linewidth=1.1, linestyle=(0, (4, 3)))
    ax.text(2, 1.02, "raw mean: every order was late", fontsize=12, color=MUTED, va="bottom")
    ax.text(2, prior - 0.02, f"overall rate {prior:.2f}", fontsize=12, color=MUTED, va="top")
    ax.set_xscale("log")
    ax.set_xlim(1, 100)
    ax.set_ylim(0.3, 1.12)
    ax.set_xticks([1, 3, 10, 30, 100])
    ax.set_xticklabels(["1", "3", "10", "30", "100"])
    ax.set_xlabel("orders from the ZIP code, all of them late")
    ax.set_ylabel("encoded value")
    fig.text(0.04, 0.855, "A ZIP code whose every order was late", fontsize=13, fontweight="bold", color=INK)

    ax2 = fig.add_axes([0.12, 0.10, 0.84, 0.28])
    xs = np.arange(len(sweep))
    values = [v for _, v in sweep]
    best = int(np.argmax(values))
    ax2.plot(xs, values, color=BLUE, linewidth=2.2, zorder=2)
    ax2.scatter(xs, values, s=60, color=[AMBER if i == best else BLUE for i in range(len(sweep))], zorder=3, linewidths=0)
    ax2.set_xticks(xs)
    ax2.set_xticklabels([f"{m:,}" for m, _ in sweep], fontsize=11)
    ax2.set_ylim(0.62, 0.72)
    ax2.set_xlabel("smoothing weight m (0 = trust every ZIP code's own mean)")
    ax2.set_ylabel("test AUC")
    ax2.text(xs[best], values[best] + 0.006, f"m = {sweep[best][0]}: {values[best]:.3f}", ha="center", fontsize=12, color=AMBER_TEXT)
    fig.text(0.04, 0.455, "How much to smooth: test AUC of the encoded column", fontsize=13, fontweight="bold", color=INK)
    style.save(fig, OUT / "smoothing-shrinks.svg", "Smoothing pulls the encoding of rare ZIP codes toward the overall rate, and the test AUC peaks at a middle value of m",
               f"Top: curves of the encoded value of a ZIP code whose every order was late, against its number of orders from 1 to 100, for m = 1, 10 and 100, between the raw mean of 1.0 and the overall late rate of {prior:.2f}. "
               f"A larger m keeps a ZIP code with few orders closer to the overall rate for longer. Bottom: the test AUC for m from 0 to 10,000, highest at m = {sweep[best][0]} ({values[best]:.3f}).")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_interactions(folder):
    text = read(folder, "p10_interactions.out.txt")
    blocks = re.split(r"\n(?=\d+b?\. )", text)
    parsed = {}
    for block in blocks:
        head = re.match(r"(\d+b?)\. ", block)
        if head:
            parsed[head.group(1)] = [(name.strip(), float(mean)) for name, mean in re.findall(r"^  (.+?)\s+mean\s+(-?[\d.]+)", block, flags=re.M)]
    fig = style.new_figure(7.4, 7.6)
    style.heading(fig, "An interaction a linear model needs and a tree finds", "Mean over 20 seeds, on rows held out from fitting.")
    colours = [GREY, BLUE, AMBER]
    names = ["linear, raw columns", "linear + interaction column", "trees, raw columns"]

    ax = fig.add_axes([0.30, 0.50, 0.65, 0.35])
    groups = [("x1 * x2\n2,000 rows", "1"), ("x1 * x2\n100 rows", "1b"), ("debt / income\n2,000 rows", "2")]
    for g, (label, key) in enumerate(groups):
        for k, (name, value) in enumerate(parsed[key]):
            y = g * 4 + k
            ax.barh(y, max(value, 0), color=colours[k], height=0.85, zorder=3, label=names[k] if g == 0 else None)
            ax.text(max(value, 0) + 0.015, y, f"{value:.2f}", va="center", fontsize=12, color=INK)
    ax.set_yticks([g * 4 + 1 for g in range(3)])
    ax.set_yticklabels([g[0] for g in groups])
    ax.set_xlim(0, 1.15)
    ax.set_xlabel("R-squared (0 = no better than the mean)")
    ax.legend(loc="upper left", bbox_to_anchor=(-0.1, -0.2), ncol=1, frameon=False, fontsize=11)
    ax.invert_yaxis()

    ax2 = fig.add_axes([0.30, 0.085, 0.65, 0.17])
    cross = parsed["3"]
    labels = ["logistic, region + season", "logistic + crossed column", "tree, depth 1", "tree, depth 2"]
    cols = [GREY, BLUE, GREY, AMBER]
    for k, (name, value) in enumerate(cross):
        ax2.barh(k, value - 0.5, left=0.5, color=cols[k], height=0.7, zorder=3)
        ax2.text(max(value, 0.5) + 0.01, k, f"{value:.2f}", va="center", fontsize=12, color=INK)
    ax2.axvline(0.5, color=MUTED, linewidth=1.2, linestyle=(0, (4, 3)), zorder=4)
    ax2.set_yticks(range(len(cross)))
    ax2.set_yticklabels(labels, fontsize=11)
    ax2.set_xlim(0.4, 0.95)
    ax2.set_xlabel("AUC (0.5 is a coin flip)")
    ax2.invert_yaxis()
    fig.text(0.04, 0.285, "Late only when region and season differ", fontsize=13, fontweight="bold", color=INK)
    style.save(fig, OUT / "interaction-gain.svg", "A product, a ratio and a crossed column: the gain a linear model gets from an interaction feature, and what trees find alone",
               "Top: held-out R-squared for three constructed numeric tables. For the product of two columns with 2,000 rows a linear model on the raw columns scores about 0 and "
               f"{parsed['1'][1][1]:.2f} with the product added, while boosted trees on the raw columns score {parsed['1'][2][1]:.2f}; with only 100 rows the trees score {parsed['1b'][2][1]:.2f}. "
               f"For a ratio the linear model scores {parsed['2'][0][1]:.2f} raw and {parsed['2'][1][1]:.2f} with the ratio. Bottom: for two categorical columns whose effect is only in the pair, "
               f"AUC is {cross[0][1]:.2f} for separate one-hot columns, {cross[1][1]:.2f} with the crossed column, {cross[2][1]:.2f} for a depth-1 tree and {cross[3][1]:.2f} for a depth-2 tree.")


if __name__ == "__main__":
    folder = sys.argv[1]
    OUT.mkdir(parents=True, exist_ok=True)
    figure_tail(folder)
    figure_leak(folder)
    figure_smoothing(folder)
    figure_interactions(folder)
