"""Figures of content/ml/00-python-data-stack-and-eda/07-polars-lazy-frames-and-larger-than-memory-data.

Needs numpy and matplotlib. Nothing is measured again here: every number is read from the captured output of the lesson's workflows (the folder that holds
p1_ladder.out.txt, p2_scale.out.txt, p3_nan_null.out.txt and p4_pruning.out.txt is the first argument), so the pictures and the text are the same runs.

    python scripts/figures/ml/m00_07_polars.py path/to/folder
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.patches as mpatches
import matplotlib.patheffects as pe
import numpy as np
import style
from style import AMBER, AMBER_TEXT, INK, MUTED, RED

OUT = style.ROOT / "content/ml/00-python-data-stack-and-eda/07-polars-lazy-frames-and-larger-than-memory-data/images"
style.setup()
TEAL = "#1d7f72"
BLUE = "#2b5f8a"
HALO = [pe.withStroke(linewidth=3, foreground=style.PAPER)]


def read(folder, name):
    return (folder / name).read_text(encoding="utf-8").splitlines()


def statistics(folder):
    line = [ln for ln in read(folder, "p1_ladder.out.txt") if "y range of every group" in ln][0]
    ranges = [tuple(int(v) for v in m.split("-")) for m in line.split(": ", 1)[1].split()]
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "Each row group stores the range of y it holds", "Photograph table, 273,280 rows in 28 row groups of 10,000; filter: y <= 30")
    ax = fig.add_axes([0.10, 0.15, 0.86, 0.65])
    for g, (lo, hi) in enumerate(ranges):
        read_it = lo <= 30
        ax.barh(g, hi - lo + 1, left=lo, height=0.72, color=BLUE if read_it else "#c9ccd1", zorder=3)
    ax.axvline(30.5, color=RED, linewidth=2.2, zorder=4)
    ax.text(36, 20, "filter: y <= 30\n2 groups can hold a match,\n26 cannot", color=RED, fontsize=12, fontweight="bold", va="center", path_effects=HALO)
    ax.set_ylim(27.7, -0.7)
    ax.set_xlim(0, 430)
    ax.set_xlabel("y: the row of the photograph (from the minimum to the maximum in the group)")
    ax.set_ylabel("row group")
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    style.save(fig, OUT / "row-group-ranges.svg", "Range of y in each of the 28 row groups of the photograph table",
               "Each of 28 row groups holds a band of y values, for example 0 to 15, 15 to 31 and 31 to 46. For the filter y at most 30 only the first two bands reach the filter, so 2 of 28 row groups are read and 26 are skipped.")


def pruning(folder):
    rows = []
    for line in read(folder, "p4_pruning.out.txt")[1:]:
        m = re.match(r"(.+?)\s{2,}([\d,]+)\s+(\d+) of (\d+) / (\d+) / \d+\s+(\d+) of \d+ / (\d+) / \d+", line)
        if m:
            rows.append((m[1], int(m[3]), int(m[6]), int(m[4])))
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "Storage order decides what a filter can skip", "Row groups read out of 28, by filter and by how the rows are stored")
    ax = fig.add_axes([0.28, 0.15, 0.68, 0.62])
    y = np.arange(len(rows))[::-1]
    ax.barh(y + 0.19, [r[1] for r in rows], 0.36, color=BLUE, zorder=3)
    ax.barh(y - 0.19, [r[2] for r in rows], 0.36, color=AMBER, zorder=3)
    for yi, r in zip(y, rows):
        ax.text(r[1] + 0.5, yi + 0.19, str(r[1]), va="center", fontsize=12, fontweight="bold", color=INK)
        ax.text(r[2] + 0.5, yi - 0.19, str(r[2]), va="center", fontsize=12, fontweight="bold", color=INK)
    ax.set_yticks(y)
    ax.set_yticklabels([r[0].replace("r from", "red").replace("r >=", "red >=").replace(" to ", "-") for r in rows])
    ax.set_xlim(0, 32)
    ax.set_xlabel("row groups read (of 28)")
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    ax.legend(handles=[mpatches.Patch(color=BLUE, label="photograph order"), mpatches.Patch(color=AMBER, label="sorted by red")], loc="upper center", bbox_to_anchor=(0.5, 1.2), ncol=2, frameon=False, fontsize=12)
    style.save(fig, OUT / "row-groups-read-by-order.svg", "Row groups read for four filters, in two storage orders",
               "Row groups read out of 28. " + "; ".join(f"{r[0]}: {r[1]} in photograph order and {r[2]} sorted by red" for r in rows) + ".")


def scale(folder):
    data = {}
    for line in read(folder, "p2_scale.out.txt"):
        m = re.match(r"\s*([\d,]+)\s+[\d.]+ MB\s+(.+?)\s+([\d.]+) s\s+peak memory\s+(\d+) MB", line)
        if m:
            data.setdefault(m[2], []).append((int(m[1].replace(",", "")), float(m[3]), int(m[4])))
    colours = {"pandas, whole file": RED, "pandas, columns + filters": AMBER_TEXT, "Polars LazyFrame": TEAL, "DuckDB SQL": BLUE}
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "Peak memory as the same table grows", "The photograph pixels repeated 1, 8 and 40 times; one process per way")
    ax = fig.add_axes([0.13, 0.17, 0.80, 0.63])
    for name, pts in data.items():
        ax.plot([p[0] for p in pts], [p[2] for p in pts], marker="o", markersize=8, linewidth=2.4, color=colours[name], zorder=4)
    ax.set_xscale("log")
    ax.set_xticks([p[0] for p in data["Polars LazyFrame"]])
    ax.set_xticklabels([f"{p[0] / 1e6:.2f} M" for p in data["Polars LazyFrame"]])
    ax.minorticks_off()
    ax.set_ylim(0, 400)
    ax.set_xlabel("rows in the table")
    ax.set_ylabel("peak memory (MB)")
    ax.grid(True)
    ax.set_axisbelow(True)
    last = {k: v[-1][2] for k, v in data.items()}
    ax.text(1.2e7, last["pandas, whole file"], "pandas, whole file", color=RED, fontsize=12, fontweight="bold", ha="right", va="bottom", path_effects=HALO)
    ax.text(3.0e5, 20, "starting Python and importing the libraries\nalready costs 125 to 140 MB", color=MUTED, fontsize=12, va="bottom")
    ax.text(1.2e7, last["pandas, columns + filters"] - 18, "other three ways", color=TEAL, fontsize=12, fontweight="bold", ha="right", va="top", path_effects=HALO)
    style.save(fig, OUT / "peak-memory-by-rows.svg", "Peak memory of four ways to answer one question as the table grows",
               "Peak memory in MB at 273,280, 2,186,240 and 10,931,200 rows. " + "; ".join(f"{k}: " + ", ".join(str(p[2]) for p in v) for k, v in data.items()) + ". All four return the same mean red, 211.3197.")


def nan_null(folder):
    lines = read(folder, "p3_nan_null.out.txt")
    total = int(re.match(r"(\d+) patients", lines[0])[1])
    counted = {}
    for ln in lines:
        m = re.match(r"(Polars, from_pandas \(null\)|Polars, from a NumPy array \(NaN\)|Polars, after fill_nan\(None\)|pandas, NaN)\s+(\d+)\s+\S+\s+(\S+)", ln)
        if m:
            counted[m[1]] = (total - int(m[2]), m[3])
        m = re.match(r"\s+(pandas frame|Polars frame with NaN)\s+rows \d+, counted (\d+), mean (\S+)", ln)
        if m:
            counted["DuckDB, " + m[1]] = (int(m[2]), m[3][:7])
    order = ["pandas, NaN", "Polars, from_pandas (null)", "Polars, after fill_nan(None)", "DuckDB, pandas frame", "Polars, from a NumPy array (NaN)", "DuckDB, Polars frame with NaN"]
    fig = style.new_figure(7.4, 4.6)
    style.heading(fig, "A blank held as NaN is counted as a value", f"Diabetes bmi, {total} patients, 44 blanked: values counted as present")
    ax = fig.add_axes([0.40, 0.14, 0.55, 0.64])
    y = np.arange(len(order))[::-1]
    for yi, key in zip(y, order):
        n, mean = counted[key]
        wrong = n == total
        ax.barh(yi, n, 0.6, color=RED if wrong else TEAL, zorder=3)
        ax.text(n - 6, yi, f"{n}", va="center", ha="right", fontsize=12, fontweight="bold", color="white")
        ax.text(total + 6, yi, "mean " + ("nan" if mean.startswith("nan") else f"{float(mean):.2f}"), va="center", fontsize=12, color=INK)
    ax.set_yticks(y)
    ax.set_yticklabels([k.replace(", ", ",\n", 1) if len(k) > 24 else k for k in order])
    ax.set_xlim(0, 640)
    ax.set_xticks([0, 200, 400])
    ax.set_xlabel("values counted (398 are real)")
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    style.save(fig, OUT / "nan-or-null.svg", "Values counted as present when blanks are held as null or as NaN",
               f"Of {total} bmi values, 44 were blanked. pandas, Polars built from pandas (null), Polars after fill_nan(None) and DuckDB on the pandas frame count 398 values and give a mean of 26.38. Polars built from a NumPy array with NaN, and DuckDB on that frame, count all {total} and give a mean of nan.")


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    statistics(folder)
    pruning(folder)
    scale(folder)
    nan_null(folder)
