"""Figures of content/ml/00-python-data-stack-and-eda/08-data-visualization-with-matplotlib-and-seaborn (the three older figures come from the lesson's own
Workflows 1 to 3 and are not touched here).

Needs numpy, matplotlib, scikit-learn and statsmodels. The numbers written on the pictures are read from the captured output of the lesson's programs
(pass the three paths: p2_axis.out.txt p3_engel.out.txt p4_ecdf.out.txt), so the picture and the text are the same run.

    python scripts/figures/ml/m00_08_charts.py p2_axis.out.txt p3_engel.out.txt p4_ecdf.out.txt [axis bins engel]
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from sklearn.datasets import load_diabetes, load_iris
from statsmodels.datasets import engel
from style import AMBER, AMBER_TEXT, INK, MUTED, RED, SUBTLE

OUT = style.ROOT / "content/ml/00-python-data-stack-and-eda/08-data-visualization-with-matplotlib-and-seaborn/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"


def find(text, pattern):
    m = re.search(pattern, text)
    if not m:
        raise SystemExit(f"not found in the captured output: {pattern}")
    return m.groups()


def axis(p2):
    text = Path(p2).read_text(encoding="utf-8")
    base145 = float(find(text, r"starts at 145: second bar is ([\d.]+) times")[0])
    base0 = float(find(text, r"starts at   0: second bar is ([\d.]+) times")[0])
    lie = float(find(text, r"starts at 145: .*exaggerates the difference ([\d.]+) times")[0])
    lo, hi = (float(v) for v in find(text, r"95% interval (-?[\d.]+) to (-?[\d.]+)"))
    data = load_diabetes(scaled=False)
    sex, y = data.data[:, data.feature_names.index("sex")], data.target
    a, b = y[sex == 1], y[sex == 2]
    fig = style.new_figure(7.4, 4.9)
    style.heading(fig, "The same two means, drawn three ways", "Disease progression, 442 diabetes patients, by the two codes of the sex column")
    pos = [0.07, 0.40, 0.72]
    for i, p in enumerate(pos):
        ax = fig.add_axes([p + (0.03 if i == 0 else 0.0), 0.22, 0.22, 0.58])
        ax.set_xticks([0, 1])
        ax.set_xticklabels(["code 1", "code 2"])
        ax.set_xlim(-0.6, 1.6)
        if i < 2:
            lo_y = 145 if i == 0 else 0
            ax.bar([0, 1], [a.mean() - lo_y, b.mean() - lo_y], bottom=lo_y, width=0.62, color=[GREY, AMBER], zorder=3)
            ax.set_ylim(lo_y, 160 if i == 0 else 175)
            ax.set_yticks([145, 150, 155, 160] if i == 0 else [0, 50, 100, 150])
            ax.set_title("starts at 145" if i == 0 else "starts at 0", loc="left", fontsize=12, color=RED if i == 0 else INK, fontweight="bold")
            txt = f"{base145:.2f}x as long" if i == 0 else f"{base0:.2f}x as long"
            ax.text(0.5, 0.97, txt, transform=ax.transAxes, ha="center", va="top", fontsize=12, color=RED if i == 0 else MUTED)
            ax.grid(True, axis="y")
            ax.set_axisbelow(True)
        else:
            rng = np.random.default_rng(8)
            for k, (v, c) in enumerate(((a, BLUE), (b, AMBER_TEXT))):
                ax.scatter(k + rng.uniform(-0.28, 0.28, len(v)), v, s=9, color=c, alpha=0.45, linewidth=0, zorder=2)
                ax.plot([k - 0.34, k + 0.34], [v.mean()] * 2, color=INK, linewidth=2.4, zorder=4)
            ax.set_ylim(0, 360)
            ax.set_title("every patient", loc="left", fontsize=12, fontweight="bold")
            ax.grid(True, axis="y")
            ax.set_axisbelow(True)
    fig.text(0.04, 0.095, f"Difference of means {b.mean() - a.mean():.1f}; 95% bootstrap interval {lo:.1f} to {hi:.1f}: includes zero.", fontsize=12, color=MUTED, ha="left")
    fig.text(0.04, 0.045, f"The axis that starts at 145 exaggerates the difference {lie:.0f} times.", fontsize=12, color=RED, ha="left")
    style.save(fig, OUT / "same-means-three-charts.svg", "The same two means drawn with three different baselines",
               f"Three panels of the mean disease progression of two groups of diabetes patients, 149.0 and 155.7. With the y-axis starting at 145 the second bar is {base145:.2f} times as long as the first; "
               f"starting at 0 it is {base0:.2f} times as long; the third panel shows every patient as a point, spread from about 25 to about 346 in both groups. The 95% bootstrap interval for the difference of means is {lo:.1f} to {hi:.1f}, which includes zero.")


def bins(p4):
    text = Path(p4).read_text(encoding="utf-8")
    lo, hi = (float(v) for v in find(text, r"from ([\d.]+) cm to ([\d.]+) cm, where it stays"))
    petal = np.sort(load_iris().data[:, 2])
    fig = style.new_figure(7.4, 6.8)
    style.heading(fig, "The bin width decides whether the gap is visible", "Petal length of 150 iris flowers: no petal is between 1.9 and 3.0 cm")
    spots = [(0.10, 0.60), (0.58, 0.60), (0.10, 0.10), (0.58, 0.10)]
    for k, (x, y) in enumerate(spots):
        ax = fig.add_axes([x, y, 0.37, 0.25])
        if k < 3:
            width = (2.0, 0.5, 0.1)[k]
            edges = np.arange(1.0, 7.0 + width, width)
            counts, _ = np.histogram(petal, bins=edges)
            ax.bar(edges[:-1] + width / 2, counts, width=width * 0.94, color=AMBER if k == 1 else GREY, zorder=3)
            ax.set_title(f"bins {width:g} cm wide", loc="left", fontsize=12, fontweight="bold", color=INK)
            ax.set_ylabel("flowers")
            ax.set_xlim(0.8, 7.2)
            ax.grid(True, axis="y")
            ax.set_axisbelow(True)
            if k == 0:
                ax.text(0.97, 0.95, "one hump", transform=ax.transAxes, ha="right", va="top", fontsize=12, color=MUTED)
            if k == 1:
                ax.text(2.6, counts.max() * 0.62, "two\ngroups", ha="center", va="center", fontsize=12, color=AMBER_TEXT, fontweight="bold")
            if k == 2:
                ax.text(0.97, 0.95, "13 peaks, mostly\nnoise", transform=ax.transAxes, ha="right", va="top", fontsize=12, color=MUTED)
        else:
            y_e = np.arange(1, len(petal) + 1) / len(petal)
            ax.step(petal, y_e, where="post", color=BLUE, linewidth=2.2, zorder=3)
            ax.axvspan(lo, hi, color=AMBER, alpha=0.28, zorder=1)
            ax.set_title("no bins: the ECDF", loc="left", fontsize=12, fontweight="bold")
            ax.set_ylabel("share of flowers")
            ax.set_xlim(0.8, 7.2)
            ax.set_ylim(0, 1.03)
            ax.text((lo + hi) / 2, 0.62, "flat", fontsize=12, color=AMBER_TEXT, ha="center", fontweight="bold")
            ax.grid(True)
            ax.set_axisbelow(True)
        ax.set_xlabel("petal length, cm")
    style.save(fig, OUT / "iris-bin-width-and-ecdf.svg", "One set of petal lengths in three bin widths and as an ECDF",
               "Four panels for the petal length of 150 iris flowers. With 2 cm bins the histogram has one hump; with 0.5 cm bins it shows two groups with an empty stretch between 1.9 and 3.0 cm; "
               f"with 0.1 cm bins there are 13 peaks, mostly noise. The ECDF has no bins and stays flat at 0.33 from {lo:.1f} to {hi:.1f} cm.")


def engel_fig(p3):
    text = Path(p3).read_text(encoding="utf-8")
    span_lin, span_log = (float(v) for v in find(text, r"linear axis: ([\d.]+)% of the width; log axis: ([\d.]+)% of the width"))
    r2_lin, r2_log, slope = (float(v) for v in (find(text, r"linear: .*R\^2 ([\d.]+);")[0], find(text, r"log-log: .*R\^2 ([\d.]+);")[0], find(text, r"\+ ([\d.]+) log income")[0]))
    df = engel.load_pandas().data
    x, y = df["income"].to_numpy(), df["foodexp"].to_numpy()
    fig = style.new_figure(7.4, 4.9)
    style.heading(fig, "The same 235 households on linear and on log axes", "Annual income and food spending of Belgian households (Engel, 1857)")
    for k, (px, title) in enumerate(((0.12, "linear axes"), (0.62, "log axes"))):
        ax = fig.add_axes([px, 0.25, 0.34, 0.55])
        ax.scatter(x, y, s=16, color=BLUE if k == 0 else AMBER_TEXT, alpha=0.55, linewidth=0, zorder=3)
        if k == 0:
            s, i = np.polyfit(x, y, 1)
            g = np.array([x.min(), x.max()])
            ax.plot(g, s * g + i, color=INK, linewidth=1.8, zorder=4)
            ax.set_xlabel("income")
            ax.text(0.03, 0.95, f"middle half of\nhouseholds: {span_lin:.1f}%\nof the width", transform=ax.transAxes, ha="left", va="top", fontsize=12, color=RED)
        else:
            b, a = np.polyfit(np.log(x), np.log(y), 1)
            g = np.array([x.min(), x.max()])
            ax.plot(g, np.exp(a) * g**b, color=INK, linewidth=1.8, zorder=4)
            ax.set_xscale("log")
            ax.set_yscale("log")
            ax.set_xticks([500, 1000, 2000, 4000])
            ax.set_xticklabels(["500", "1,000", "2,000", "4,000"])
            ax.set_yticks([300, 600, 1200, 2000])
            ax.set_yticklabels(["300", "600", "1,200", "2,000"])
            ax.minorticks_off()
            ax.set_xlabel("income (log scale)")
            ax.text(0.03, 0.95, f"middle half of\nhouseholds: {span_log:.1f}%\nof the width", transform=ax.transAxes, ha="left", va="top", fontsize=12, color=AMBER_TEXT)
        ax.set_title(title, loc="left", fontsize=12, fontweight="bold")
        ax.set_ylabel("food spending" if k == 0 else "food (log scale)")
        ax.grid(True)
        ax.set_axisbelow(True)
    fig.text(0.04, 0.095, f"A straight line: R squared {r2_lin:.2f} on linear axes, {r2_log:.2f} on log axes (slope {slope:.2f}).", fontsize=12, color=MUTED)
    fig.text(0.04, 0.045, "Only on log axes does the spread stay alike across incomes.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "engel-linear-vs-log.svg", "Engel's household data on linear and on log axes",
               f"Two scatter plots of annual income against food spending for 235 households. On linear axes the middle half of the households fills {span_lin:.1f}% of the width and the points fan out to the right; "
               f"on log axes it fills {span_log:.1f}% and the points follow a straight line with slope {slope:.2f}.")


if __name__ == "__main__":
    p2, p3, p4 = sys.argv[1:4]
    which = set(sys.argv[4:]) or {"axis", "bins", "engel"}
    if "axis" in which:
        axis(p2)
    if "bins" in which:
        bins(p4)
    if "engel" in which:
        engel_fig(p3)
