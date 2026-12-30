"""Figures of content/ml/05-feature-engineering-and-feature-stores/06-delayed-labels-and-feature-freshness.

Needs numpy, matplotlib. The pictures are drawn from the numbers the lesson's programs printed: pass the folder with the captured outputs
(p02_dip.out.txt, p03_maturity.out.txt, p06_tradeoff.out.txt, p08_freshness_skew.out.txt, p10_delay_monitor.out.txt). Only the smooth curve of the
delay is computed here, from the lesson's own constants (median 14 days, spread 0.7).

    python scripts/figures/ml/m05_06_delayed_labels.py <folder with the .out.txt files>
"""
import re
import sys
from math import erf, log, sqrt
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from style import AMBER, AMBER_TEXT, INK, MUTED, RED, SUBTLE

OUT = style.ROOT / "content/ml/05-feature-engineering-and-feature-stores/06-delayed-labels-and-feature-freshness/images"
style.setup()
BLUE = "#2b5f8a"
MEDIAN_DELAY, SPREAD = 14.0, 0.7


def read(folder, name):
    return (Path(folder) / name).read_text(encoding="utf-8")


def figure_dip(folder):
    text = read(folder, "p02_dip.out.txt")
    rows = [tuple(float(v) for v in m.groups()) for m in re.finditer(r"^\s*(\d+)-\d+\s+\d+-\d+\s+([\d.]+)\s+([\d.]+)\s+[\d.]+\s+[\d.]+$", text, flags=re.M)]
    assert len(rows) == 6, rows
    fig = style.new_figure(7.4, 5.4)
    style.heading(fig, "The newest payments look cleaner than they are", "Fraud rate by week of payment, as the table stood on day 150.")
    ax = fig.add_axes([0.13, 0.2, 0.82, 0.58])
    xs = np.arange(len(rows))
    w = 0.38
    ax.bar(xs - w / 2, [r[1] for r in rows], w, color=BLUE, label="true rate (known only later)")
    ax.bar(xs + w / 2, [r[2] for r in rows], w, color=RED, label="rate the labels show on day 150")
    for x, r in zip(xs, rows):
        ax.text(x + w / 2, r[2] + 0.0006, f"{r[2] / r[1]:.0%}", ha="center", va="bottom", fontsize=11, color=RED)
    ax.set_xticks(xs)
    ax.set_xticklabels([f"{int(r[0])}-{int(r[0]) + 6}\n{150 - int(r[0]) - 7}-{150 - int(r[0])} d old" for r in rows], fontsize=10.5)
    ax.set_ylim(0, 0.0385)
    ax.set_ylabel("share of payments marked fraud")
    ax.set_xlabel("payments made in days (age on day 150)")
    ax.legend(loc="upper left", frameon=False, fontsize=11, ncol=1)
    style.save(fig, OUT / "newest-payments-look-clean.svg", "The fraud rate the labels show falls toward zero for the newest weeks of payments",
               "Bars for six weeks of payments, days 105 to 146, on day 150. True fraud rate is about 0.019 for the first two weeks and about 0.029 to 0.030 after day 120. "
               f"The rate the labels show is {rows[0][2]:.4f}, {rows[1][2]:.4f}, {rows[2][2]:.4f}, {rows[3][2]:.4f}, {rows[4][2]:.4f} and {rows[5][2]:.4f}, "
               f"which is {rows[0][2] / rows[0][1]:.0%}, {rows[1][2] / rows[1][1]:.0%}, {rows[2][2] / rows[2][1]:.0%}, {rows[3][2] / rows[3][1]:.0%}, {rows[4][2] / rows[4][1]:.0%} and {rows[5][2] / rows[5][1]:.0%} of the true rate.")


def figure_maturity(folder):
    text = read(folder, "p03_maturity.out.txt")
    pts = [(float(a), float(b)) for a, b in re.findall(r"a payment\s+(\d+) days old:\s+([\d.]+)", text)]
    assert len(pts) == 7, pts
    ages = np.linspace(0.5, 100, 400)
    cdf = [0.5 * (1 + erf((log(a) - log(MEDIAN_DELAY)) / (SPREAD * sqrt(2)))) for a in ages]
    fig = style.new_figure(7.4, 5.2)
    style.heading(fig, "How long a label takes to arrive", "Share of the eventual fraud labels that exist when a payment is this old.")
    ax = fig.add_axes([0.13, 0.2, 0.82, 0.6])
    ax.plot(ages, cdf, color=BLUE, linewidth=2.2, zorder=2)
    ax.scatter([p[0] for p in pts], [p[1] for p in pts], s=70, color=BLUE, zorder=4, linewidths=0, label="measured on 5,696 constructed fraud payments")
    ax.axhline(0.95, color=SUBTLE, linewidth=1.2, linestyle=(0, (4, 3)))
    ax.axvline(45.4, color=RED, linewidth=1.6, linestyle=(0, (4, 3)))
    ax.text(47, 0.48, "95% of labels\narrive by 45 days", color=RED, fontsize=11.5, va="center")
    ax.axvline(14, color=AMBER_TEXT, linewidth=1.4, linestyle=(0, (4, 3)))
    ax.text(15.5, 0.12, "half arrive\nby 14 days", color=AMBER_TEXT, fontsize=11.5)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 1.03)
    ax.set_xlabel("age of the payment (days)")
    ax.set_ylabel("share of labels that exist")
    ax.legend(loc="lower right", frameon=False, fontsize=11)
    style.save(fig, OUT / "how-long-labels-take.svg", "Half of the fraud labels exist after 14 days and 95 percent after about 45",
               "A rising curve of the share of eventual fraud labels that exist against the age of the payment, with measured points at 7, 14, 21, 30, 45, 60 and 90 days: "
               + ", ".join(f"{int(a)} days {b:.3f}" for a, b in pts) + ".")


def figure_tradeoff(folder):
    text = read(folder, "p06_tradeoff.out.txt")
    rows = [tuple(float(v) for v in m.groups()) for m in re.finditer(r"^\s*(\d+)\s+\d+-\d+\s+([\d.]+)\s+[\d.]+\s+([\d.]+)\s+([\d.]+)\s+\d+% of rows", text, flags=re.M)]
    assert len(rows) == 8, rows
    ms = [r[0] for r in rows]
    fig = style.new_figure(7.4, 6.4)
    style.heading(fig, "Waiting for labels removes the bias and the newest data", "Training on day 150, a 60-day window that ends M days before today.")
    a = fig.add_axes([0.13, 0.57, 0.82, 0.25])
    a.plot(range(len(ms)), [r[1] for r in rows], color=BLUE, linewidth=2.2, marker="o", markersize=7)
    a.axhline(1.0, color=SUBTLE, linewidth=1.1, linestyle=(0, (4, 3)))
    a.set_ylim(0.5, 1.05)
    a.set_xticks(range(len(ms)))
    a.set_xticklabels([])
    a.set_ylabel("rate seen / true rate", fontsize=11.5)
    b = fig.add_axes([0.13, 0.14, 0.82, 0.30])
    b.plot(range(len(ms)), [r[2] for r in rows], color=RED, linewidth=2.2, marker="o", markersize=7)
    best = int(np.argmin([r[2] for r in rows]))
    b.scatter([best], [rows[best][2]], s=170, facecolor="none", edgecolor=INK, linewidths=1.6, zorder=5)
    b.set_xticks(range(len(ms)))
    b.set_xticklabels([str(int(m)) for m in ms])
    b.set_ylim(0.1155, 0.1215)
    b.set_ylabel("log loss, next 14 days", fontsize=11.5)
    b.set_xlabel("maturity M: days the newest payments are held back")
    style.save(fig, OUT / "cost-of-waiting.svg", "A short wait fixes most of the label bias and a long wait costs accuracy",
               "Top: the rate the labels show divided by the true rate in the training window, for M of 0, 7, 14, 21, 30, 45, 60 and 90 days: "
               + ", ".join(f"{r[1]:.3f}" for r in rows) + ". Bottom: log loss on the next 14 days, "
               + ", ".join(f"{r[2]:.4f}" for r in rows) + f"; the lowest is at M of {int(rows[best][0])} days.")


def figure_freshness(folder):
    text = read(folder, "p08_freshness_skew.out.txt")
    fresh = float(re.search(r"on every payment\s+([\d.]+)", text).group(1))
    hours = [(int(h), float(v)) for h, v in re.findall(r"^\s*(\d+) hours\s+([\d.]+)$", text, flags=re.M)]
    assert len(hours) == 4, hours
    labels = ["on every\npayment"] + [f"every {h} h" for h, _ in hours]
    values = [fresh] + [v for _, v in hours]
    fig = style.new_figure(7.4, 5.2)
    style.heading(fig, "A feature that is stale when served", "AUC of a model trained on a fresh feature. Dashed line: 0.5.")
    ax = fig.add_axes([0.13, 0.2, 0.82, 0.58])
    colors = [BLUE] + [RED] * 4
    ax.bar(range(5), values, 0.6, color=colors)
    for x, v in enumerate(values):
        ax.text(x, v + 0.012, f"{v:.3f}", ha="center", va="bottom", fontsize=12, color=INK)
    ax.axhline(0.5, color=SUBTLE, linewidth=1.2, linestyle=(0, (4, 3)))
    ax.set_xticks(range(5))
    ax.set_xticklabels(labels, fontsize=11.5)
    ax.set_ylim(0.4, 1.05)
    ax.set_ylabel("AUC on days 20 to 30")
    ax.set_xlabel("how the feature is refreshed at serving")
    style.save(fig, OUT / "stale-feature-auc.svg", "The AUC falls from 0.97 to 0.53 as the store is refreshed less often",
               "Bars of AUC for a model trained on the feature counted at the moment of each payment: " + ", ".join(f"{l.replace(chr(10), ' ')} {v:.3f}" for l, v in zip(labels, values))
               + ". The dashed line marks 0.5, a coin toss.")


def figure_monitor(folder):
    text = read(folder, "p10_delay_monitor.out.txt")
    rows = []
    for m in re.finditer(r"^\s*(\d+)-\d+\s+\d+-\d+\s+([\d.]+)\s+(\(too young\)|[\d.]+)\s+\d+\s+([\d.]+)$", text, flags=re.M):
        rows.append((int(m.group(1)), float(m.group(2)), None if m.group(3).startswith("(") else float(m.group(3)), float(m.group(4))))
    assert len(rows) == 11, rows
    xs = [r[0] + 3.5 for r in rows]
    fig = style.new_figure(7.4, 6.4)
    style.heading(fig, "Watching label delay without fooling yourself", "By week of payment, seen on day 150. Chargebacks slow from day 100.")
    a = fig.add_axes([0.13, 0.57, 0.82, 0.25])
    a.plot(xs, [r[1] for r in rows], color=RED, linewidth=2.2, marker="o", markersize=6)
    a.axvline(100, color=SUBTLE, linewidth=1.3, linestyle=(0, (4, 3)))
    a.set_xticklabels([])
    a.set_ylim(0, 30)
    a.set_ylabel("median delay of the\nlabels that arrived (d)", fontsize=11)
    b = fig.add_axes([0.13, 0.14, 0.82, 0.30])
    old = [(x, r[2]) for x, r in zip(xs, rows) if r[2] is not None]
    b.plot([p[0] for p in old], [p[1] for p in old], color=BLUE, linewidth=2.2, marker="o", markersize=6, label="measured (week at least 21 days old)")
    young = [(x, r[3]) for x, r in zip(xs, rows) if r[2] is None]
    b.scatter([p[0] for p in young], [p[1] for p in young], s=46, facecolor="none", edgecolor=SUBTLE, linewidths=1.4, label="not yet measurable")
    b.axvline(100, color=SUBTLE, linewidth=1.3, linestyle=(0, (4, 3)))
    b.axhline(0.55, color=AMBER_TEXT, linewidth=1.3, linestyle=(0, (2, 2)))
    b.text(72, 0.57, "alert level", color=AMBER_TEXT, fontsize=10.5)
    b.set_ylim(0.1, 1.0)
    b.set_ylabel("share arriving within 21 d", fontsize=11)
    b.set_xlabel("day the payments were made")
    b.legend(loc="upper right", frameon=False, fontsize=10)
    for ax in (a, b):
        ax.set_xlim(66, 150)
    a.text(101, 2, "slowdown starts", color=MUTED, fontsize=10.5)
    style.save(fig, OUT / "watching-label-delay.svg", "The median delay of the labels that arrived falls for recent weeks even when delays grow",
               "Two panels by week of payment, days 70 to 146, on day 150. Top: the median delay of the chargebacks that have arrived is "
               + ", ".join(f"{r[1]:.1f}" for r in rows) + " days. Bottom: the share of chargebacks arriving within 21 days of the payment, measurable only for weeks at least 21 days old, is "
               + ", ".join(f"{r[2]:.2f}" for r in rows if r[2] is not None) + "; it falls from about 0.8 to about 0.4 after the slowdown on day 100, and crosses an alert level of 0.55 in the week of days 98 to 104.")


if __name__ == "__main__":
    folder = sys.argv[1]
    OUT.mkdir(parents=True, exist_ok=True)
    figure_dip(folder)
    figure_maturity(folder)
    figure_tradeoff(folder)
    figure_freshness(folder)
    figure_monitor(folder)
