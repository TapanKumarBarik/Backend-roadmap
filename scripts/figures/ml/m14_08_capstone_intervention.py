"""Figures of content/ml/14-privacy-and-causal-inference/08-capstone-evaluate-a-customer-intervention.

Needs numpy, pandas, scikit-learn and matplotlib. The capstone's own files (intervention_data.py, reference_solution.py) are written by the lesson, so this script takes
them from the lesson's code blocks, runs the reference estimators on the same synthetic data and draws what it computed:

    python scripts/figures/ml/m14_08_capstone_intervention.py WORKDIR     # WORKDIR is created; writes images/*.svg into the module

Nothing here is random: the data, the bootstrap and the noise are seeded, so a figure drawn twice is the same file.
"""
import re
import sys
import warnings
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from matplotlib.ticker import NullFormatter
from style import AMBER, AMBER_TEXT, INK, MUTED, RED, SUBTLE

MODULE = style.ROOT / "content/ml/14-privacy-and-causal-inference/08-capstone-evaluate-a-customer-intervention"
OUT = MODULE / "images"
style.setup()
TEAL = "#1d7f72"
BLUE = "#2b5f8a"
warnings.simplefilter("ignore")


def extract_files(work):
    """Write intervention_data.py and reference_solution.py from the python blocks of the lesson, found by the docstring on their first line."""
    work.mkdir(parents=True, exist_ok=True)
    text = (MODULE / "README.md").read_text(encoding="utf-8")
    wanted = {"intervention_data.py": None, "reference_solution.py": None}
    for block in re.findall(r"```python\n(.*?)```", text, flags=re.S):
        for name in wanted:
            if block.startswith(f'"""{name}'):
                wanted[name] = block
    for name, code in wanted.items():
        if code is None:
            raise SystemExit(f"{name} is not in the lesson")
        (work / name).write_text(code, encoding="utf-8", newline="\n")


def estimates(m, data):
    """The effect estimated several ways, with intervals, against the planted truth of the observational part."""
    df, planted = data
    rct, obs = df[df["part"] == "rct"].reset_index(drop=True), df[df["part"] == "obs"].reset_index(drop=True)
    cov = m.COVARIATES
    rows = []
    e, lo, hi = m.naive_effect(rct)
    rows.append(("A/B part: naive", e, lo, hi, TEAL))
    e, lo, hi = m.naive_effect(obs)
    rows.append(("observational: naive", e, lo, hi, RED))
    lo, hi = m.bootstrap_interval(m.adjusted_effect, obs, cov)
    rows.append(("observational: adjusted", m.adjusted_effect(obs, cov), lo, hi, TEAL))
    lo, hi = m.bootstrap_interval(m.ipw_effect, obs, cov)
    rows.append(("observational: weighted by\n1 / propensity", m.ipw_effect(obs, cov), lo, hi, TEAL))
    lo, hi = m.bootstrap_interval(m.adjusted_effect, obs, cov + ["calls_30d"])
    rows.append(("observational: adjusted\nplus calls_30d", m.adjusted_effect(obs, cov + ["calls_30d"]), lo, hi, RED))
    truth = float(obs["planted"].mean())
    fig = style.new_figure(7.0, 4.6)
    style.heading(fig, "The effect of the offer, estimated five ways", "Dots: estimate. Bars: 95% interval. Line: the planted effect")
    ax = fig.add_axes([0.37, 0.14, 0.59, 0.66])
    for i, (label, e, lo, hi, color) in enumerate(rows):
        y = len(rows) - 1 - i
        ax.plot([lo, hi], [y, y], color=color, linewidth=2.6, solid_capstyle="round")
        ax.plot([e], [y], "o", color=color, markersize=9)
    ax.axvline(truth, color=INK, linewidth=1.6, linestyle=(0, (4, 3)))
    ax.axvline(0, color=SUBTLE, linewidth=1.0)
    ax.text(truth + 0.004, len(rows) - 0.45, f"planted {truth:+.3f}", ha="left", va="bottom", fontsize=12, color=INK)
    ax.set_yticks(range(len(rows)))
    ax.set_yticklabels([r[0] for r in rows][::-1], fontsize=12)
    ax.set_ylim(-0.6, len(rows) - 0.1)
    ax.set_xlim(-0.12, 0.30)
    ax.set_xlabel("effect on the chance of staying")
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    style.save(fig, OUT / "estimates-vs-truth.svg", "Estimates of the offer's effect against the planted truth",
               "Five estimates with 95 percent intervals. The naive difference in the randomised part and the two adjusted estimates in the observational part have intervals that contain the planted effect of about plus 0.056. "
               "The naive difference in the observational part is negative, with an interval that excludes the truth. Adding calls counted after the offer pushes the estimate to about plus 0.21, far above the truth.")
    return rows, truth


def love_plot(m, data):
    df, planted = data
    rct, obs = df[df["part"] == "rct"], df[df["part"] == "obs"]
    cov = m.COVARIATES
    a, b = m.standardised_differences(rct, cov), m.standardised_differences(obs, cov)
    fig = style.new_figure(7.0, 4.2)
    style.heading(fig, "Did the offered accounts start like the others?", "Standardised mean difference, offered minus not offered")
    ax = fig.add_axes([0.25, 0.15, 0.71, 0.62])
    ax.axvspan(-0.1, 0.1, color=style.TINT, zorder=0)
    ax.axvline(0, color=SUBTLE, linewidth=1.0)
    for i, c in enumerate(cov):
        y = len(cov) - 1 - i
        ax.plot([a[c], b[c]], [y, y], color=style.RULE, linewidth=2.0, zorder=1)
        ax.plot([a[c]], [y], "o", color=TEAL, markersize=10, zorder=3, label="A/B part (coin flip)" if i == 0 else None)
        ax.plot([b[c]], [y], "s", color=RED, markersize=10, zorder=3, label="observational (the team chose)" if i == 0 else None)
    ax.set_yticks(range(len(cov)))
    ax.set_yticklabels(cov[::-1], fontsize=12)
    ax.set_xlim(-0.2, 1.0)
    ax.set_ylim(-0.6, len(cov) - 0.4)
    ax.set_xlabel("standardised difference (shaded: within 0.1)")
    ax.legend(loc="lower right", frameon=False, fontsize=12)
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    style.save(fig, OUT / "balance-love-plot.svg", "Standardised differences of the covariates between offered and not-offered accounts",
               "For four covariates, a dot for the randomised part and a square for the observational part. In the randomised part all four dots lie in the shaded band within 0.1 of zero. "
               "In the observational part usage drop differs by about 0.8 and open tickets by about 0.5: the team offered the accounts that were already in trouble.")
    return a, b


def uplift_fifths(m, data):
    df, planted = data
    rct, obs = df[df["part"] == "rct"].reset_index(drop=True), df[df["part"] == "obs"].reset_index(drop=True)
    scores = m.uplift_scores(obs, rct, m.COVARIATES)
    order = np.argsort(np.argsort(scores)) * 5 // len(scores)
    fig = style.new_figure(7.0, 4.6)
    style.heading(fig, "Who responds? Effect by fifth of predicted uplift", "Measured in the A/B part, on accounts the model never saw")
    ax = fig.add_axes([0.14, 0.20, 0.82, 0.57])
    ax.axhline(0, color=SUBTLE, linewidth=1.0)
    ax.axhline(m.BREAK_EVEN, color=AMBER_TEXT, linewidth=1.5, linestyle=(0, (4, 3)))
    ax.text(5.45, m.BREAK_EVEN + 0.006, f"break-even {m.BREAK_EVEN:.2f}", ha="right", va="bottom", fontsize=12, color=AMBER_TEXT)
    out = []
    for fifth in range(5):
        mask = order == fifth
        e, lo, hi = m.naive_effect(rct[mask])
        truth = float(rct["planted"][mask].mean())
        ax.plot([fifth + 1, fifth + 1], [lo, hi], color=BLUE, linewidth=2.6, solid_capstyle="round")
        ax.plot([fifth + 1], [e], "o", color=BLUE, markersize=9, label="measured, 95% interval" if fifth == 0 else None)
        ax.plot([fifth + 1.18], [truth], "D", color=INK, markersize=7, label="planted average" if fifth == 0 else None)
        out.append((fifth + 1, e, lo, hi, truth))
    ax.set_xticks(range(1, 6))
    ax.set_xticklabels(["1\nlowest", "2", "3", "4", "5\nhighest"])
    ax.set_xlim(0.5, 5.6)
    ax.set_ylabel("effect on the chance of staying")
    ax.set_xlabel("fifth of predicted uplift")
    ax.legend(loc="upper left", frameon=False, fontsize=12)
    ax.grid(True, axis="y")
    style.save(fig, OUT / "uplift-by-fifth.svg", "Effect of the offer by fifth of predicted uplift",
               "Five groups of accounts ordered by the model's predicted uplift. The measured effect in the randomised part rises from about minus 0.03 in the lowest fifth to about plus 0.16 in the highest, "
               "following the planted averages. The fourth and fifth fifths lie above the break-even effect of 0.05 and the first three below it.")
    return out


def dp_curves(m, data):
    df, planted = data
    rct = df[df["part"] == "rct"].reset_index(drop=True)
    rng = np.random.default_rng(0)
    epsilons = np.array([0.1, 0.3, 1.0, 3.0, 10.0])
    fig = style.new_figure(7.0, 4.7)
    style.heading(fig, "What a private release costs", "Median error of the released effect; dotted line: the ordinary sampling error")
    ax = fig.add_axes([0.14, 0.15, 0.82, 0.62])
    result = {}
    for size, color in ((10_000, TEAL), (1_000, BLUE), (200, RED)):
        group = rct.iloc[:size]
        exact, lo, hi = m.naive_effect(group)
        errors = [np.median([abs(m.dp_release(group, e, rng)["effect"] - exact) for _ in range(1000)]) for e in epsilons]
        ax.plot(epsilons, errors, color=color, linewidth=2.2, marker="o", markersize=6, label=f"{size:,} accounts")
        ax.axhline((hi - lo) / 2 / 1.96, color=color, linewidth=1.3, linestyle=(0, (1, 2)))
        result[size] = errors
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.xaxis.set_minor_formatter(NullFormatter())
    ax.set_xticks(epsilons)
    ax.set_xticklabels(["0.1", "0.3", "1", "3", "10"])
    ax.set_xlabel("epsilon (smaller means more private)")
    ax.set_ylabel("median |released effect - exact effect|")
    ax.grid(True, axis="y")
    ax.legend(loc="lower left", frameon=False, fontsize=12)
    style.save(fig, OUT / "dp-noise.svg", "Error added by a differentially private release against epsilon",
               "On log scales, three lines for groups of 10,000, 1,000 and 200 accounts: the median error of the released effect falls as epsilon grows, and is lowest for the largest group. "
               "Dotted horizontal lines give each group's ordinary sampling error. For 10,000 accounts the privacy noise is below the sampling error at every epsilon shown; for 200 accounts it is above the sampling error at epsilon 0.1 and 0.3 and below it from epsilon 1.")
    return result


def main(work):
    extract_files(work)
    sys.path.insert(0, str(work))
    import intervention_data as d
    import reference_solution as m
    df = d.generate()
    df["planted"] = df["account_id"].map(d.truth())
    data = (df, None)
    rows, truth = estimates(m, data)
    for row in rows:
        print(row[0], [round(v, 4) for v in row[1:4]], "planted", round(truth, 4))
    print(love_plot(m, data))
    for row in uplift_fifths(m, data):
        print([round(v, 3) for v in row])
    print(dp_curves(m, data))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(Path(sys.argv[1]).resolve())
