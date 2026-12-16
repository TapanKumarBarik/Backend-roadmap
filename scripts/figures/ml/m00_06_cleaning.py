"""Figures of content/ml/00-python-data-stack-and-eda/06-data-cleaning-missing-values-and-outliers.

Needs numpy and matplotlib. Nothing is measured again here: every number is read from the captured output of the lesson's workflows (the folder that holds
p1_ladder.out.txt, p2_mnar.out.txt and p3_outliers.out.txt is the first argument), so the pictures and the text are the same runs.

    python scripts/figures/ml/m00_06_cleaning.py path/to/folder
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
import style
from style import AMBER, AMBER_TEXT, INK, MUTED, RED

OUT = style.ROOT / "content/ml/00-python-data-stack-and-eda/06-data-cleaning-missing-values-and-outliers/images"
style.setup()
TEAL = "#1d7f72"
BLUE = "#2b5f8a"
HALO = [__import__("matplotlib.patheffects", fromlist=["x"]).withStroke(linewidth=3, foreground=style.PAPER)]


def listwise(folder):
    shares, seen, expected = [], [], []
    for line in (folder / "p1_ladder.out.txt").read_text(encoding="utf-8").splitlines():
        m = re.match(r"\s*(\d+)% of each of 10 columns blank at random: (\d+) of (\d+) rows survive \(([\d.]+)%; expected \(1 - p\) to the power 10: ([\d.]+)%\)", line)
        if m:
            shares.append(int(m[1]))
            seen.append(float(m[4]))
            expected.append(float(m[5]))
    fig = style.new_figure(7.4, 4.4)
    style.heading(fig, "Dropping every row with a blank throws rows away fast", "Diabetes table, 442 rows, 10 columns, blanks injected at random")
    ax = fig.add_axes([0.12, 0.15, 0.83, 0.65])
    x = np.arange(len(shares))
    ax.bar(x, seen, 0.5, color=BLUE, zorder=3)
    ax.plot(x, expected, linestyle="none", marker="_", markersize=70, markeredgewidth=3, color=AMBER_TEXT, zorder=4)
    for i, v in enumerate(seen):
        ax.text(i, v + 2, f"{v:.1f}% kept", ha="center", fontsize=12, color=INK, fontweight="bold")
    ax.set_xticks(x)
    ax.set_xticklabels([f"{s}% of each\ncolumn blank" for s in shares])
    ax.set_ylim(0, 112)
    ax.set_ylabel("rows that survive (%)")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.text(2.45, 100, "bar: observed\ndash: (1 - p) to the power 10", fontsize=12, color=AMBER_TEXT, ha="right", va="top")
    style.save(fig, OUT / "rows-lost-by-dropping.svg", "Rows that survive dropping every row with a blank",
               "With 442 rows and 10 columns, blanks injected at random in 2 percent, 5 percent and 10 percent of each column leave " +
               ", ".join(f"{v:.1f} percent" for v in seen) + " of the rows; the formula (1 - p) to the power 10 gives " + ", ".join(f"{v:.1f}" for v in expected) + " percent.")


def mnar(folder):
    text = (folder / "p2_mnar.out.txt").read_text(encoding="utf-8").splitlines()
    true = re.search(r"mean ([\d.]+), standard deviation ([\d.]+)", text[0])
    true_mean, true_sd = float(true[1]), float(true[2])
    groups, current = {}, None
    for line in text[1:]:
        m = re.match(r"(at random|high values go): ", line)
        if m:
            current = m[1]
            groups[current] = {}
            continue
        m = re.match(r"  (drop the blanks|fill with the mean|fill with the median|fill from the other columns)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)", line)
        if m and current:
            groups[current][m[1]] = (float(m[2]), float(m[3]))
    methods = ["drop the blanks", "fill with the mean", "fill with the median", "fill from the other columns"]
    names = ["drop", "mean", "median", "other\ncolumns"]
    fig = style.new_figure(7.4, 4.9)
    style.heading(fig, "Blanks hit the mean and the spread, and the fill hides it", "bmi, 20% blanked: at random, or with high values most likely to go")
    for k, (key, label, ref) in enumerate([("mean", "mean bmi", true_mean), ("sd", "standard deviation of bmi", true_sd)]):
        ax = fig.add_axes([0.11 + k * 0.46, 0.22, 0.36, 0.56])
        for j, (mech, colour, shift) in enumerate([("at random", TEAL, -0.14), ("high values go", RED, 0.14)]):
            vals = [groups[mech][m][k] for m in methods]
            ax.plot(np.arange(4) + shift, vals, linestyle="none", marker="o", markersize=9, color=colour, zorder=4)
        ax.axhline(ref, color=INK, linewidth=1.6, linestyle=(0, (4, 3)), zorder=2)
        ax.set_xticks(range(4))
        ax.set_xticklabels(names, fontsize=12)
        ax.set_xlabel("how the blanks are handled", fontsize=12)
        ax.tick_params(axis="x", labelsize=12)
        lo = min(min(g[m][k] for m in methods) for g in groups.values())
        hi = max(max(g[m][k] for m in methods) for g in groups.values())
        pad = (hi - lo) * 0.25
        ax.set_ylim(min(lo, ref) - pad, max(hi, ref) + pad)
        ax.set_title(label, fontsize=12, color=INK, loc="left")
        ax.grid(True, axis="y")
        ax.set_axisbelow(True)
        ax.text(3.45, ref, f"true {ref:.2f}", fontsize=12, color=INK, ha="right", va="bottom", path_effects=HALO)
    fig.text(0.11, 0.05, "teal: blanks at random", color=TEAL, fontsize=12, fontweight="bold")
    fig.text(0.50, 0.05, "red: high values most likely blank", color=RED, fontsize=12, fontweight="bold")
    r = groups["high values go"]
    style.save(fig, OUT / "missing-mean-and-spread.svg", "Mean and spread of bmi after handling injected blanks",
               f"Diabetes bmi with 20 percent blanked. True mean {true_mean:.2f}, true standard deviation {true_sd:.2f}. With the highest values most likely to go, dropping the blanks gives a mean of "
               f"{r['drop the blanks'][0]:.2f}, filling with the mean gives the same mean and a standard deviation of {r['fill with the mean'][1]:.2f}, and filling from the other columns gives "
               f"{r['fill from the other columns'][0]:.2f} and {r['fill from the other columns'][1]:.2f}. With blanks at random the mean stays near {groups['at random']['drop the blanks'][0]:.2f}.")


def outliers(folder):
    rows = []
    for line in (folder / "p3_outliers.out.txt").read_text(encoding="utf-8").splitlines():
        m = re.match(r"(z-score > 3|IQR fences|robust z > 3.5|IQR fences on log\(x\))\s+(\d+)\s+(\d+)\s+(\d+)\s", line)
        if m:
            rows.append((m[1], int(m[3]), int(m[4])))
    fig = style.new_figure(7.4, 4.6)
    style.heading(fig, "Outlier flags fall on one class", "Breast-cancer table, column 'area error', 212 malignant and 357 benign tumours")
    ax = fig.add_axes([0.26, 0.17, 0.70, 0.63])
    y = np.arange(len(rows))[::-1]
    ax.barh(y, [r[1] for r in rows], 0.55, color=RED, zorder=3, label="malignant")
    ax.barh(y, [r[2] for r in rows], 0.55, left=[r[1] for r in rows], color=AMBER, zorder=3, label="benign")
    for yi, r in zip(y, rows):
        ax.text(r[1] + r[2] + 1.5, yi, f"{r[1] + r[2]}", va="center", fontsize=12, fontweight="bold", color=INK)
    ax.set_yticks(y)
    ax.set_yticklabels([r[0].replace(" on log(x)", "\non log(x)") for r in rows])
    ax.set_xlim(0, 100)
    ax.set_xlabel("rows flagged")
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    ax.text(98, y[0] - 0.05, "malignant", color=RED, fontsize=12, fontweight="bold", ha="right")
    ax.text(98, y[0] - 0.40, "benign", color=AMBER_TEXT, fontsize=12, fontweight="bold", ha="right")
    style.save(fig, OUT / "outlier-flags-by-class.svg", "Outlier flags in 'area error' by tumour class",
               "Rows flagged in the area error column: " + "; ".join(f"{r[0]}: {r[1]} malignant and {r[2]} benign" for r in rows) + ".")


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    listwise(folder)
    mnar(folder)
    outliers(folder)
