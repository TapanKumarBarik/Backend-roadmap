"""Figures of content/ml/00-python-data-stack-and-eda/05-pandas-groupby-merge-pivot-and-windows.

Needs numpy, pandas, matplotlib, scikit-learn and statsmodels. The numbers in the pictures and in their descriptions are read from the captured output of
the lesson's programs (the folder holding p2_groupby_one_line.out.txt, p4_iris_merge.out.txt and p5_windows.out.txt is the first argument), so the
pictures and the text are the same runs. The two time series are drawn from the statsmodels data sets themselves.

    python scripts/figures/ml/m00_05_wrangling.py path/to/folder [weights merge window leak]
"""
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import statsmodels.api as sm

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import style
from style import AMBER, AMBER_TEXT, INK, MUTED, PAPER, RED, SUBTLE

OUT = style.ROOT / "content/ml/00-python-data-stack-and-eda/05-pandas-groupby-merge-pivot-and-windows/images"
style.setup()
TEAL = "#1d7f72"
BLUE = "#2b5f8a"


def read(folder, name):
    return (Path(folder) / name).read_text(encoding="utf-8")


def weights(folder):
    text = read(folder, "p2_groupby_one_line.out.txt")
    rows = [(int(m[1]), int(m[2]), float(m[3])) for m in re.finditer(r"^(\d+)\s+(\d+)\s+([\d.]+)$", text, re.M)]
    of_means = float(re.search(r"mean of the \d+ decade means:\s+([\d.]+)", text)[1])
    overall = float(re.search(r"mean of the 442 rows:\s+([\d.]+)", text)[1])
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "Seven decade means, and two ways to average them", "Dot area is the number of patients in the group; bmi of the 442 diabetes patients")
    ax = fig.add_axes([0.11, 0.16, 0.85, 0.62])
    xs = np.arange(len(rows))
    ax.axhline(overall, color=TEAL, linewidth=2.2, zorder=2)
    ax.axhline(of_means, color=RED, linewidth=2.2, linestyle=(0, (5, 3)), zorder=2)
    ax.scatter(xs, [r[2] for r in rows], s=[r[1] * 9 + 40 for r in rows], color=BLUE, alpha=0.85, zorder=4, edgecolor=PAPER, linewidth=1.5)
    for x, r in zip(xs, rows):
        ax.text(x, 21.1, f"{r[1]}", ha="center", va="center", fontsize=12, color=INK)
    ax.set_xticks(xs)
    ax.set_xticklabels([f"{r[0]}s" for r in rows])
    ax.set_ylim(20.6, 29.6)
    ax.set_xlim(-0.6, len(rows) - 0.4)
    ax.set_ylabel("mean bmi")
    ax.set_xlabel("age group (the number above the axis is its patient count)")
    ax.text(-0.5, 29.1, f"solid: mean of the 442 rows, {overall:.3f}", color=TEAL, fontsize=12, ha="left", va="center", fontweight="bold")
    ax.text(-0.5, 28.3, f"dashed: mean of the 7 group means, {of_means:.3f}", color=RED, fontsize=12, ha="left", va="center", fontweight="bold")
    style.save(fig, OUT / "group-weights.svg", "Mean bmi by decade of age and two averages of it",
               f"Mean bmi of the diabetes patients in seven age groups, with the number of patients in each: {', '.join(f'{r[0]}s {r[2]:.2f} ({r[1]} patients)' for r in rows)}. "
               f"The mean of the 442 rows is {overall:.3f}; the mean of the seven group means is {of_means:.3f}, because the 3 patients of the smallest group count as much as the 125 of the largest.")


def merge(folder):
    text = read(folder, "p4_iris_merge.out.txt")
    found = re.findall(r"^\s{2}(.{42}) rows\s+(\d+)\s+mean sepal length ([\d.]+)", text, re.M)
    labels = ["one row per species", "versicolor listed twice", "inner, virginica missing", "left, virginica missing"]
    rows = [int(r[1]) for r in found]
    means = [float(r[2]) for r in found]
    assert len(rows) == 4, found
    fig = style.new_figure(7.4, 4.3)
    style.heading(fig, "Four joins of the same 150 flowers to a species lookup", "Rows after the join, and the mean sepal length it gives (real mean: 5.8433)")
    ax = fig.add_axes([0.33, 0.16, 0.62, 0.62])
    ys = np.arange(len(rows))[::-1]
    colours = [TEAL, RED, RED, AMBER]
    ax.barh(ys, rows, color=colours, height=0.6, zorder=3)
    ax.axvline(150, color=INK, linewidth=1.3, linestyle=(0, (4, 3)), zorder=4)
    for y, r, m in zip(ys, rows, means):
        ax.text(r + 3, y, f"{r} rows, mean {m:.4f}", va="center", fontsize=12, color=INK)
    ax.set_yticks(ys)
    ax.set_yticklabels(labels)
    ax.set_xlim(0, 330)
    ax.set_xlabel("rows after the join")
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    style.save(fig, OUT / "merge-row-counts.svg", "Row counts and means after four joins of the iris table to a lookup",
               f"Joining the 150 iris flowers to a species lookup: one row per species gives {rows[0]} rows and mean sepal length {means[0]}; versicolor listed twice gives {rows[1]} rows and mean {means[1]}; "
               f"an inner join without virginica gives {rows[2]} rows and mean {means[2]}; a left join without virginica keeps {rows[3]} rows, {means[3]}, with 50 missing species names.")


def window(folder):
    text = read(folder, "p5_windows.out.txt")
    m = re.search(r"1964-05-30\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(\d+)", text)
    by_rows, by_days = float(m[2]), float(m[3])
    seen = sm.datasets.co2.load_pandas().data["co2"].dropna()
    part = seen.loc["1963-12-01":"1964-08-01"]
    end = pd.Timestamp("1964-05-30")
    rows4 = seen.loc[:end].tail(4)
    days28 = seen.loc[end - pd.Timedelta(days=27):end]
    fig = style.new_figure(7.4, 4.5)
    style.heading(fig, "On 30 May 1964, four rows reach back to January", "Weekly CO2 at Mauna Loa (ppm); weeks with no reading are not in the table")
    ax = fig.add_axes([0.12, 0.16, 0.84, 0.62])
    ax.plot(part.index, part.values, color=SUBTLE, linewidth=1.0, zorder=2)
    ax.scatter(part.index, part.values, s=22, color=SUBTLE, zorder=3)
    ax.scatter(rows4.index, rows4.values, s=70, color=RED, zorder=5, label="last 4 rows")
    ax.scatter(days28.index, days28.values, s=36, color="white", edgecolor=TEAL, linewidth=2.2, zorder=6, label="last 28 days")
    ax.set_ylabel("CO2 (ppm)")
    import matplotlib.dates as mdates
    ax.xaxis.set_major_locator(mdates.MonthLocator(bymonth=[1, 3, 5, 7]))
    ax.xaxis.set_major_formatter(mdates.DateFormatter("%b %Y"))
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.text(rows4.index[0], rows4.values.min() - 0.5, f"mean of the last 4 rows: {by_rows:.2f}", color=RED, fontsize=12, fontweight="bold", va="top")
    ax.text(pd.Timestamp("1964-03-01"), 319.3, f"mean of the last 28 days: {by_days:.2f}\n(one reading, 30 May)", color=TEAL, fontsize=12, fontweight="bold", va="center")
    style.save(fig, OUT / "window-rows-vs-days.svg", "A four-row window and a 28-day window on weekly CO2 data with a gap",
               f"Weekly CO2 readings from December 1963 to August 1964 with no readings between 18 January and 30 May. On 30 May 1964 the mean of the last 4 rows is {by_rows:.2f}, "
               f"because the window reaches back to January; the mean of the last 28 days is {by_days:.2f}, from the one reading in that period.")


def leak(folder):
    text = read(folder, "p5_windows.out.txt")
    r_leaky = float(re.search(r"leaky:[^:]*: ([\d.]+)", text)[1])
    r_honest = float(re.search(r"honest:[^:]*: ([\d.]+)", text)[1])
    macro = sm.datasets.macrodata.load_pandas().data
    growth = macro["realgdp"].pct_change() * 100
    frame = pd.DataFrame({"growth": growth, "leaky": growth.rolling(4).mean(), "honest": growth.shift(1).rolling(4).mean()}).dropna()
    fig = style.new_figure(7.4, 4.0)
    style.heading(fig, "A window that includes this quarter looks twice as predictive", "US real GDP growth (% per quarter, 1960 to 2009) against two 4-quarter means")
    for k, (col, colour, r, title) in enumerate((("leaky", RED, r_leaky, "this quarter included"), ("honest", TEAL, r_honest, "previous 4 quarters only"))):
        ax = fig.add_axes([0.1 + k * 0.47, 0.17, 0.40, 0.50])
        ax.scatter(frame[col], frame["growth"], s=16, color=colour, alpha=0.7, zorder=3)
        ax.set_xlim(-2.2, 3.2)
        ax.set_ylim(-4.2, 4.2)
        ax.set_xlabel("4-quarter mean")
        if k == 0:
            ax.set_ylabel("growth")
        ax.set_title(f"{title}\ncorrelation {r:.3f}", fontsize=12, color=colour, fontweight="bold", loc="left")
        ax.grid(True)
        ax.set_axisbelow(True)
    style.save(fig, OUT / "leaky-window-feature.svg", "Growth against a leaky and an honest 4-quarter mean",
               f"Quarterly US real GDP growth against the mean of the last four quarters including the current one (correlation {r_leaky:.3f}) and against the mean of the previous four quarters (correlation {r_honest:.3f}). "
               "The first feature contains a quarter of the value it is supposed to predict.")


if __name__ == "__main__":
    folder = sys.argv[1]
    for name in sys.argv[2:] or ["weights", "merge", "window", "leak"]:
        globals()[name](folder)
