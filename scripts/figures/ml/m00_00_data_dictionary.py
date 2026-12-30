"""Figures of content/ml/00-python-data-stack-and-eda/00-your-data-rows-columns-types-and-a-data-dictionary.

Needs only numpy and matplotlib. The numbers a chart draws are READ from the "Observed output" blocks of the lesson's README, so a figure and the text are the
same run: when a program is run again and its output pasted, running this script redraws the figures. The first figure is a drawing of the ticket table's
nine columns and has no data.
"""
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import style
from matplotlib.patches import FancyBboxPatch
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, SUBTLE, TINT

MODULE = style.ROOT / "content/ml/00-python-data-stack-and-eda/00-your-data-rows-columns-types-and-a-data-dictionary"
OUT = MODULE / "images"
style.setup()
BLUE = "#2f6f9f"
TEXT = (MODULE / "README.md").read_text(encoding="utf-8")
BLOCKS = re.findall(r"```text\n(.*?)```", TEXT, flags=re.S)


def block_with(*needles):
    for b in BLOCKS:
        if all(n in b for n in needles):
            return b
    raise SystemExit(f"no output block with {needles}")


def column_kinds():
    rows = [
        ("ticket_id", "id", "T0001", "name a row; never arithmetic"),
        ("customer_id", "id", "0412", "join key; keep as text"),
        ("created_at", "datetime", "2026-03-02 09:14", "parts, differences, split by time"),
        ("channel", "categorical", "email", "one yes/no column per value"),
        ("tier", "ordinal", "gold", "use the order, not the gaps"),
        ("is_repeat", "boolean", "False", "code as 0 and 1"),
        ("message", "text", "Cannot log in ...", "turn into numbers first"),
        ("first_reply_minutes", "numeric", "35", "arithmetic is meaningful"),
        ("resolved_in_24h", "target", "1", "what we predict"),
    ]
    fill = {"id": SUBTLE, "datetime": BLUE, "categorical": AMBER, "ordinal": AMBER_TEXT, "boolean": "#4c8a5b", "text": MUTED, "numeric": INK, "target": "#a3301c"}
    fig = style.new_figure(7, 6.4)
    style.heading(fig, "The ticket table: nine columns, seven kinds", "What each column is, an example, and what a model may do with it")
    ax = fig.add_axes([0.0, 0.0, 1.0, 1.0])
    ax.set_xlim(0, 7)
    ax.set_ylim(6.4, 0)
    ax.axis("off")
    print("column kinds: drawn from the constant table,", len(rows), "rows")
    for i, (name, kind, example, use) in enumerate(rows):
        y = 1.2 + i * 0.57
        ax.add_patch(FancyBboxPatch((0.22, y - 0.25), 6.56, 0.5, boxstyle="round,pad=0,rounding_size=0.06", facecolor=TINT if i % 2 == 0 else PAPER, edgecolor=CARD_EDGE, linewidth=0.8))
        ax.text(0.34, y - 0.08, name, fontsize=11.5, color=INK, va="center", family="DejaVu Sans Mono", fontweight="bold")
        ax.text(0.34, y + 0.13, f"e.g. {example}", fontsize=11, color=MUTED, va="center")
        ax.add_patch(FancyBboxPatch((3.0, y - 0.15), 1.1, 0.3, boxstyle="round,pad=0,rounding_size=0.08", facecolor=fill[kind], edgecolor="none"))
        ax.text(3.55, y, kind, fontsize=11, color="white", va="center", ha="center", fontweight="bold")
        ax.text(4.28, y, use, fontsize=11, color=INK, va="center")
    style.save(fig, OUT / "column-kinds.svg", "The ticket table: nine columns, seven kinds",
               "A table drawn as a figure: the nine columns of the ticket table, each with its kind as a coloured label, an example value and what a model may do with it. The target is marked.")


def label_delay():
    block = block_with("label not yet known")
    days, true_rate, export_rate, unknown = [], [], [], []
    for line in block.splitlines():
        m = re.match(r"\s*(\d+)\s+(\d+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)%", line)
        if m:
            days.append(int(m.group(1)))
            true_rate.append(float(m.group(3)))
            export_rate.append(float(m.group(4)))
            unknown.append(float(m.group(5)))
    x = np.arange(len(days))
    fig = style.new_figure(7, 4.6)
    style.heading(fig, "Share resolved in 24 hours, by day opened", "Simulated log exported at noon of day 60; % unknown = labels not yet final")
    ax = fig.add_axes([0.1, 0.22, 0.87, 0.58])
    w = 0.38
    ax.bar(x - w / 2, true_rate, w, color=PAPER, edgecolor=INK, linewidth=1.8, label="true share (known only later)")
    ax.bar(x + w / 2, export_rate, w, color=AMBER, edgecolor=AMBER_TEXT, linewidth=1.2, label="share the export shows")
    for i in range(len(days)):
        if unknown[i] > 0:
            ax.text(x[i], max(true_rate[i], export_rate[i]) + 0.03, f"{unknown[i]:.0f}%\nunknown", ha="center", va="bottom", fontsize=11, color=MUTED)
    ax.set_xticks(x, [f"day {d}" for d in days])
    ax.set_ylim(0, 1.0)
    ax.set_ylabel("share resolved")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    handles, labels = ax.get_legend_handles_labels()
    fig.legend(handles, labels, loc="lower center", ncol=2, frameon=False, fontsize=11, bbox_to_anchor=(0.5, 0.0))
    print("label delay: days", days, "true", true_rate, "export", export_rate, "unknown %", unknown)
    style.save(fig, OUT / "label-delay.svg", "True and exported share resolved, by day",
               "Two bars per day for six days of the simulated log: the true share resolved within 24 hours, which stays near 0.7 on every day, and the share shown by the export, "
               "which is the same until day 58 and then falls to 0.728 on day 59 and 0.239 on day 60.")


def noise_ceiling():
    block = block_with("true flip rate")
    flip, agree, ceiling = [], [], []
    for line in block.splitlines():
        m = re.match(r"\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*$", line)
        if m:
            flip.append(float(m.group(1)))
            agree.append(float(m.group(2)))
            ceiling.append(float(m.group(4)))
    fig = style.new_figure(7, 4.5)
    style.heading(fig, "How label noise limits what a model can score", "Two simulated labellers with the same flip rate, 3,000 tickets")
    ax = fig.add_axes([0.11, 0.3, 0.85, 0.5])
    ax.plot(flip, ceiling, color=INK, marker="o", linewidth=2.2, label="best possible accuracy against one labeller")
    ax.plot(flip, agree, color=AMBER_TEXT, marker="s", linewidth=2.2, linestyle="--", label="share of tickets the two labellers agree on")
    ax.set_xlabel("probability that a labeller flips the true answer")
    ax.set_ylabel("share")
    ax.set_ylim(0.5, 1.0)
    ax.set_xticks(flip)
    ax.grid(True, axis="y")
    handles, labels = ax.get_legend_handles_labels()
    fig.legend(handles, labels, loc="lower center", ncol=1, frameon=False, fontsize=11, bbox_to_anchor=(0.5, 0.0))
    print("noise ceiling: flip", flip, "agree", agree, "ceiling", ceiling)
    style.save(fig, OUT / "label-noise-ceiling.svg", "Label noise, agreement and the best possible accuracy",
               "Two lines against the true flip rate from 0.02 to 0.30: the share of tickets on which two labellers agree, falling from 0.960 to 0.586, "
               "and the best possible accuracy against one labeller, falling from 0.979 to 0.695.")


def id_feature():
    block = block_with("last 30% of rows")
    rows = {}
    for line in block.splitlines():
        m = re.match(r"(always the biggest class|reply_minutes only|reply_minutes \+ ticket_number)\s+([\d.]+)\s+([\d.]+)\s*$", line)
        if m:
            rows[m.group(1)] = (float(m.group(2)), float(m.group(3)))
    names = ["always the biggest class", "reply_minutes only", "reply_minutes + ticket_number"]
    labels = ["always the\nbiggest class", "honest column\nonly", "honest column\n+ ticket number"]
    random_acc = [rows[n][0] for n in names]
    later_acc = [rows[n][1] for n in names]
    x = np.arange(3)
    w = 0.36
    fig = style.new_figure(7, 4.6)
    style.heading(fig, "What a ticket number adds to a model", "Simulated tickets, the same model; accuracy on two kinds of hold-out")
    ax = fig.add_axes([0.1, 0.3, 0.87, 0.5])
    b1 = ax.bar(x - w / 2, random_acc, w, color=AMBER, edgecolor=AMBER_TEXT, linewidth=1.2, label="random 30% of the rows")
    b2 = ax.bar(x + w / 2, later_acc, w, color=PAPER, edgecolor=INK, linewidth=1.8, label="the last 30% of the rows")
    for bars in (b1, b2):
        for b in bars:
            ax.text(b.get_x() + b.get_width() / 2, b.get_height() + 0.006, f"{b.get_height():.3f}", ha="center", va="bottom", fontsize=11, color=INK)
    ax.set_xticks(x, labels)
    ax.set_ylim(0, 1.0)
    ax.set_ylabel("accuracy")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    handles, labs = ax.get_legend_handles_labels()
    fig.legend(handles, labs, loc="lower center", ncol=2, frameon=False, fontsize=11, bbox_to_anchor=(0.5, 0.0))
    print("id feature:", rows)
    style.save(fig, OUT / "id-feature.svg", "Accuracy with and without the ticket number",
               "Grouped bars of accuracy on a random hold-out and on the last 30% of the rows for three cases: always the biggest class (0.736 and 0.731), "
               "the honest column alone (0.728 and 0.726), and the honest column plus the ticket number (0.826 and 0.731).")


if __name__ == "__main__":
    column_kinds()
    label_delay()
    noise_ceiling()
    id_feature()
