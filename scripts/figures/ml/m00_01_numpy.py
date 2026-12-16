"""Figures of content/ml/00-python-data-stack-and-eda/01-numpy-ndarrays-dtypes-and-memory-layout.

Needs numpy and matplotlib. The sizes and timings are not measured again here: they are read from the captured output of the lesson's workflow 2
(pass its path as the one argument, or it is looked for next to this file), so the pictures and the numbers in the text are the same run.

    python scripts/figures/ml/m00_01_numpy.py path/to/w2_memory_speed.out.txt [layout memory time spacing]
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import style
from matplotlib.patches import FancyBboxPatch, Rectangle
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, RED, SUBTLE

OUT = style.ROOT / "content/ml/00-python-data-stack-and-eda/01-numpy-ndarrays-dtypes-and-memory-layout/images"
style.setup()
TEAL = "#1d7f72"
BLUE = "#2b5f8a"


def read_w2(path):
    text = Path(path).read_text(encoding="utf-8")
    sizes = {name: float(mb) for name, mb in re.findall(r"^(list\[float\]|ndarray float\d+)\s+([\d.]+) MB", text, flags=re.M)}
    times = [(int(s), float(mb), float(r), float(c)) for s, mb, r, c in re.findall(r"^\s*(\d+) x \d+\s+float32 \(\s*([\d.]+) MB\): rows\s+([\d.]+) ms, columns\s+([\d.]+) ms", text, flags=re.M)]
    return sizes, times


def layout():
    fig = style.new_figure(7.4, 6.0)
    style.heading(fig, "One buffer, two ways to walk it", "base = np.arange(12, dtype=np.int32).reshape(3, 4), strides (16, 4)")
    ax = fig.add_axes([0.04, 0.05, 0.92, 0.80])
    ax.set_xlim(0, 12.2)
    ax.set_ylim(-0.9, 10)
    ax.axis("off")

    def strip(y, picked, colour, label, note):
        ax.text(0, y + 1.45, label, fontsize=12, fontweight="bold", color=INK, va="bottom")
        for k in range(12):
            on = k in picked
            ax.add_patch(Rectangle((k, y), 1, 1, facecolor=colour if on else "white", edgecolor=SUBTLE, linewidth=1.2, zorder=2))
            ax.text(k + 0.5, y + 0.5, str(k), ha="center", va="center", fontsize=12, color=INK if on else MUTED, fontweight="bold" if on else "normal", zorder=3)
            ax.text(k + 0.5, y - 0.28, str(4 * k), ha="center", va="center", fontsize=10.5, color=SUBTLE)
        ax.text(0, y - 0.85, note, fontsize=12, color=MUTED, va="top")

    strip(7.2, {4, 5, 6, 7}, "#f6d9b0", "base[1, :]   a row", "bytes 16 to 31: one block, so one or two cache lines")
    strip(3.9, {2, 6, 10}, "#b9ddd6", "base[:, 2]   a column", "bytes 8, 24 and 40: 16 bytes apart, the row stride")
    strip(0.6, {0, 4, 8}, "#c8d7e6", "base.T[0, :]   the first row of the transpose", "the same bytes as column 0 of base; no copy was made")
    ax.text(12.2, 8.95, "the numbers under each cell are byte offsets", ha="right", fontsize=10.5, color=SUBTLE)
    style.save(fig, OUT / "ndarray-memory-layout.svg", "A row, a column and a transposed row in one buffer",
               "Twelve int32 numbers sit in one buffer at byte offsets 0, 4, up to 44. A row of the 3 by 4 array is four neighbouring cells, bytes 16 to 31. A column is "
               "three cells 16 bytes apart: bytes 8, 24 and 40. The first row of the transpose is the same three cells as column 0, bytes 0, 16 and 32, so a transpose copies nothing.")


def memory(sizes):
    items = [("list of floats", sizes["list[float]"], RED), ("float64", sizes["ndarray float64"], AMBER), ("float32", sizes["ndarray float32"], TEAL), ("float16", sizes["ndarray float16"], BLUE)]
    fig = style.new_figure(7.4, 3.9)
    style.heading(fig, "The same million numbers, four ways to store them", "Memory in MB; a list counts its pointers and the float objects")
    ax = fig.add_axes([0.2, 0.14, 0.72, 0.62])
    for i, (name, mb, colour) in enumerate(items):
        ax.barh(i, mb, color=colour, height=0.64, zorder=3)
        ax.text(mb + 0.5, i, f"{mb:.2f} MB" + ("" if i == 0 else f"   ({items[0][1] / mb:.1f}x smaller)"), va="center", fontsize=12, color=INK)
    ax.set_yticks(range(len(items)))
    ax.set_yticklabels([n for n, _, _ in items])
    ax.invert_yaxis()
    ax.set_xlim(0, 46)
    ax.set_xlabel("MB for 1,000,000 numbers")
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    ax.spines["left"].set_visible(False)
    ax.tick_params(axis="y", length=0)
    style.save(fig, OUT / "ndarray-bytes-per-number.svg", "Memory for a million numbers",
               f"A list of a million Python floats takes {items[0][1]:.2f} MB. An ndarray of the same numbers takes {items[1][1]:.2f} MB as float64, {items[2][1]:.2f} MB as float32 "
               f"and {items[3][1]:.2f} MB as float16.")


def timing(times):
    fig = style.new_figure(7.4, 4.6)
    style.heading(fig, "Walking against the grain costs more as the matrix grows", "Sum of every row and every column of a C-ordered float32 matrix, best of 5")
    ax = fig.add_axes([0.16, 0.17, 0.80, 0.63])
    mb = [t[1] for t in times]
    rows = [t[2] for t in times]
    cols = [t[3] for t in times]
    ax.plot(mb, cols, color=RED, marker="o", markersize=7, linewidth=2.4, zorder=4)
    ax.plot(mb, rows, color=TEAL, marker="o", markersize=7, linewidth=2.4, zorder=4)
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_xticks(mb)
    ax.set_xticklabels([f"{m:g} MB" for m in mb])
    ax.minorticks_off()
    ax.set_ylabel("time (ms)")
    ax.grid(True)
    ax.set_axisbelow(True)
    ax.text(mb[0] * 1.02, cols[2] * 1.6, "columns: every step jumps a whole row", color=RED, fontsize=12, ha="left", va="bottom")
    ax.text(mb[1] * 1.1, rows[1] * 1.45, "rows: every step is a neighbour", color=TEAL, fontsize=12, ha="left", va="bottom")
    ax.text(mb[-1], cols[-1] * 1.12, f"{cols[-1] / rows[-1]:.0f}x", color=RED, fontsize=13, fontweight="bold", ha="right", va="bottom")
    style.save(fig, OUT / "row-vs-column-time.svg", "Row sums against column sums as the matrix grows",
               "On log scales, the time to sum every row of a C-ordered float32 matrix and the time to sum every column, for matrices of "
               + ", ".join(f"{t[1]:g} MB" for t in times)
               + f". Rows stay quick; columns grow faster, from about {cols[0] / rows[0]:.1f} times the row time at the smallest size to about {cols[-1] / rows[-1]:.0f} times at the largest.")


def spacing():
    fig = style.new_figure(7.4, 5.6)
    style.heading(fig, "Floats get coarser as numbers get bigger", "Gap to the next representable number, by size of the number")
    ax = fig.add_axes([0.14, 0.15, 0.82, 0.68])
    x16 = np.logspace(0, np.log10(65504), 400).astype(np.float16)
    x16 = np.unique(x16)[:-1]  # np.spacing of the very last finite number overflows
    ax.plot(x16.astype(np.float64), np.spacing(x16).astype(np.float64), color=BLUE, linewidth=2.4, drawstyle="steps-post", zorder=4)
    x32 = np.unique(np.logspace(0, 9, 1500).astype(np.float32))
    ax.plot(x32.astype(np.float64), np.spacing(x32).astype(np.float64), color=TEAL, linewidth=2.4, drawstyle="steps-post", zorder=3)
    ax.axhline(1, color=SUBTLE, linewidth=1.2, linestyle=(0, (4, 3)), zorder=1)
    ax.plot([2**24], [2.0], "o", color=RED, markersize=9, zorder=6)
    ax.annotate("16,777,216 = 2^24\nfloat32 skips odd integers", xy=(2**24, 2.0), xytext=(1.3, 1500), fontsize=12, color=RED, arrowprops=dict(arrowstyle="->", color=RED, lw=1.4))
    ax.plot([65504], [32.0], "o", color=RED, markersize=9, zorder=6)
    ax.annotate("float16 ends at 65,504,\nwhere the gap is 32", xy=(65504, 32.0), xytext=(1.3, 120), fontsize=12, color=RED, arrowprops=dict(arrowstyle="->", color=RED, lw=1.4))
    ax.text(40, 0.0035, "float16", color=BLUE, fontsize=12, fontweight="bold")
    ax.text(1.5e4, 0.03, "float32", color=TEAL, fontsize=12, fontweight="bold")
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_xlim(1, 1e9)
    ax.set_ylim(1e-4, 1e4)
    ax.set_xlabel("the number being stored")
    ax.set_ylabel("gap to its neighbour")
    ax.grid(True)
    ax.set_axisbelow(True)
    style.save(fig, OUT / "float-spacing.svg", "Spacing of float16 and float32 numbers",
               "On log scales, the gap between neighbouring representable numbers grows in steps with the size of the number. float16 stops at 65,504, where the gap is 32. "
               "float32 reaches a gap of 2 at 16,777,216, which is 2 to the 24th power: from there on it cannot store every integer.")


if __name__ == "__main__":
    args = sys.argv[1:]
    w2 = Path(args[0]) if args and args[0].endswith(".txt") else Path(__file__).with_name("w2_memory_speed.out.txt")
    which = [a for a in args if not a.endswith(".txt")] or ["layout", "memory", "time", "spacing"]
    sizes, times = read_w2(w2)
    if "layout" in which:
        layout()
    if "memory" in which:
        memory(sizes)
    if "time" in which:
        timing(times)
    if "spacing" in which:
        spacing()
