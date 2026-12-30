"""Figures of content/ml/04-decision-trees-and-gradient-boosting/10-capstone-churn-prediction-with-xgboost-and-shap.

Needs numpy, pandas, scikit-learn, xgboost, shap, optuna, matplotlib. The capstone's own files (churn_data.py, reference_solution.py) are written by the lesson, so this script takes
them from the lesson's code blocks, runs the reference pipeline's pieces on the same data and partitions, and draws what it computed:

    python scripts/figures/ml/m04_10_capstone.py WORKDIR     # WORKDIR is created; writes images/*.svg into the module

Nothing here is random: the data, the splits and the model are seeded, so a figure drawn twice is the same file.
"""
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import style
from matplotlib.patches import FancyBboxPatch
from style import AMBER, AMBER_TEXT, INK, MUTED, RED, RULE, SUBTLE

MODULE = style.ROOT / "content/ml/04-decision-trees-and-gradient-boosting/10-capstone-churn-prediction-with-xgboost-and-shap"
OUT = MODULE / "images"
style.setup()
TEAL = "#1d7f72"
BLUE = "#3b6ea5"


def extract_files(work):
    """Write churn_data.py and reference_solution.py from the python blocks of the lesson, found by the docstring on their first line."""
    work.mkdir(parents=True, exist_ok=True)
    text = (MODULE / "README.md").read_text(encoding="utf-8")
    wanted = {"churn_data.py": None, "reference_solution.py": None}
    for block in re.findall(r"```python\n(.*?)```", text, flags=re.S):
        for name in wanted:
            if block.startswith(f'"""{name}'):
                wanted[name] = block
    for name, code in wanted.items():
        if code is None:
            raise SystemExit(f"{name} is not in the lesson")
        (work / name).write_text(code, encoding="utf-8", newline="\n")


def box(ax, x, y, w, h, color, text, text_color="white", size=12):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0,rounding_size=0.06", facecolor=color, edgecolor="none"))
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", color=text_color, fontsize=size, linespacing=1.35)


def windows():
    fig = style.new_figure(7.0, 4.0)
    style.heading(fig, "Which window each column comes from", "Everything the model reads must be known on the score date S")
    ax = fig.add_axes([0.04, 0.05, 0.92, 0.74])
    ax.set_xlim(0, 12)
    ax.set_ylim(0, 4.4)
    ax.axis("off")
    box(ax, 0.0, 2.7, 7.0, 1.4, TEAL, "Observation window:\nthe 90 days before S\nlogins, tickets, adoption, survey, plan")
    box(ax, 7.0, 2.7, 5.0, 1.4, AMBER, "Outcome window:\nthe 30 days after S\nthe label: did it cancel?", text_color=INK)
    box(ax, 7.0, 0.3, 5.0, 1.7, "#e8c9c2", "cancel_page_views_30d\nis counted in this window:\nthe decision to leave\nwrites it", text_color=RED)
    ax.plot([7.0, 7.0], [0.1, 4.25], color=INK, linewidth=2.2)
    ax.text(7.0, 4.3, "S", ha="center", va="bottom", fontsize=13, fontweight="bold", color=INK)
    ax.text(0.0, 1.15, "Not known on the score date,\nso it cannot be a feature", ha="left", va="center", fontsize=12, color=MUTED, linespacing=1.4)
    style.save(fig, OUT / "windows.svg", "The windows of a churn model",
               "A timeline with the score date S in the middle. To its left, the observation window of 90 days supplies the features. To its right, the 30-day outcome window "
               "supplies the label. The cancel-page view count is counted in the outcome window, so it cannot be known on the score date and must not be a feature.")


def utility_curve(m, parts, calibrator):
    train, val, cal, test = parts
    grid = np.linspace(0.01, 0.99, 99)
    curves = {}
    for name, part in (("validation", val), ("test", test)):
        p, y = calibrator.predict_proba(part[m.FEATURES])[:, 1], part["churned"].to_numpy()
        curves[name] = np.array([m.utility(y, p, t) for t in grid]) / 1000.0
    tau = m.choose_threshold(val["churned"], calibrator.predict_proba(val[m.FEATURES])[:, 1])
    fig = style.new_figure(7.0, 4.3)
    style.heading(fig, "Dollars the campaign adds, by threshold", "Contact an account when its calibrated p reaches the threshold")
    ax = fig.add_axes([0.13, 0.15, 0.82, 0.62])
    ax.plot(grid, curves["validation"], color=BLUE, linewidth=2.4, label="validation (900 accounts)")
    ax.plot(grid, curves["test"], color=AMBER, linewidth=2.4, label="test (1,200 accounts)")
    top = curves["test"].max()
    ax.axvline(0.10, color=SUBTLE, linewidth=1.5, linestyle=(0, (4, 3)))
    ax.text(0.105, top * 1.06, "theory 0.10", color=MUTED, fontsize=12, ha="left", va="bottom")
    ax.plot([tau], [curves["validation"][int(round((tau - 0.01) * 100))]], "o", color=BLUE, markersize=9)
    ax.annotate(f"chosen on validation: {tau:.2f}", xy=(tau, curves["validation"][int(round((tau - 0.01) * 100))]), xytext=(0.30, curves["validation"].max() * 1.02),
                fontsize=12, color=BLUE, arrowprops=dict(arrowstyle="-", color=BLUE))
    at_half = curves["test"][int(round((0.50 - 0.01) * 100))]
    ax.plot([0.5], [at_half], "o", color=RED, markersize=9)
    ax.annotate("threshold 0.50", xy=(0.5, at_half), xytext=(0.58, at_half + top * 0.30), fontsize=12, color=RED, arrowprops=dict(arrowstyle="-", color=RED))
    ax.set_xlabel("decision threshold")
    ax.set_ylabel("thousands of dollars")
    ax.set_xlim(0, 1)
    ax.set_ylim(0, top * 1.25)
    ax.grid(True, axis="y")
    ax.legend(loc="lower left", frameon=False, fontsize=12)
    style.save(fig, OUT / "utility-by-threshold.svg", "Dollars added by the retention campaign at each decision threshold",
               f"Two curves, one for the validation accounts and one for the test accounts. Both rise steeply to a peak near the theoretical 0.10, then fall steadily as the threshold rises towards 1. "
               f"The threshold chosen on validation is {tau:.2f}. At a threshold of 0.50 the test curve is under half of its peak.")
    return tau


def ece_bins(p, y, bins=10):
    index = np.minimum((p * bins).astype(int), bins - 1)
    return [(p[index == b].mean(), y[index == b].mean(), int((index == b).sum())) for b in range(bins) if (index == b).sum() >= 20]


def reliability(m, parts):
    train, val, cal, test = parts
    both = pd.concat([val, test])
    y = both["churned"].to_numpy()
    ratio = (train["churned"] == 0).sum() / (train["churned"] == 1).sum()
    plain = m.build_model(dict(m.TUNED)).fit(train[m.FEATURES], train["churned"])
    heavy = m.build_model({**m.TUNED, "scale_pos_weight": ratio}).fit(train[m.FEATURES], train["churned"])
    fixed = m.fit_calibrator(heavy, cal)
    series = [("plain model, raw", plain.predict_proba(both[m.FEATURES])[:, 1], TEAL, "o"),
              ("scale_pos_weight, raw", heavy.predict_proba(both[m.FEATURES])[:, 1], RED, "s"),
              ("scale_pos_weight + Platt", fixed.predict_proba(both[m.FEATURES])[:, 1], AMBER_TEXT, "^")]
    fig = style.new_figure(7.0, 4.5)
    style.heading(fig, "Do the probabilities mean what they say?", "Predicted against observed churn rate, 2,100 accounts that fitted nothing")
    ax = fig.add_axes([0.13, 0.15, 0.82, 0.62])
    ax.plot([0, 1], [0, 1], color=SUBTLE, linewidth=1.5, linestyle=(0, (4, 3)))
    for name, p, color, marker in series:
        pts = ece_bins(p, y)
        ax.plot([a for a, _, _ in pts], [b for _, b, _ in pts], marker=marker, color=color, linewidth=2.0, markersize=7, label=name)
    ax.set_xlabel("predicted probability (mean in the bin)")
    ax.set_ylabel("observed churn rate")
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.grid(True)
    ax.legend(loc="upper left", frameon=False, fontsize=12)
    rate, heavy_mean = y.mean(), series[1][1].mean()
    style.save(fig, OUT / "reliability.svg", "Reliability of three sets of probabilities",
               f"Predicted probability against observed churn rate in ten bins, with the diagonal for perfect probabilities. The plain model and the model recalibrated with Platt scaling lie close to the diagonal. "
               f"The model trained with scale_pos_weight lies far below it: its mean predicted probability is {heavy_mean:.3f} while the churn rate is {rate:.3f}.")


def shap_bars(m, parts, model):
    import shap
    train, val, cal, test = parts
    names = list(model[0].get_feature_names_out())
    phi = shap.TreeExplainer(model[-1]).shap_values(model[0].transform(test[m.FEATURES]))
    mean_abs = pd.Series(np.abs(phi).mean(axis=0), index=names).sort_values()
    fig = style.new_figure(7.0, 4.6)
    style.heading(fig, "What moves the scores", "Mean absolute SHAP value on the 1,200 test accounts, in log-odds")
    ax = fig.add_axes([0.37, 0.12, 0.58, 0.68])
    colors = [TEAL if n in m.ACTIONABLE else RULE for n in mean_abs.index]
    ax.barh(range(len(mean_abs)), mean_abs.values, color=colors, height=0.7)
    ax.set_yticks(range(len(mean_abs)))
    ax.set_yticklabels(mean_abs.index, fontsize=12)
    ax.set_xlabel("mean |SHAP|")
    ax.grid(True, axis="x")
    ax.set_axisbelow(True)
    ax.text(0.98, 0.10, "teal: a team can act on it\ngrey: it describes the account", transform=ax.transAxes, ha="right", va="bottom", fontsize=12, color=MUTED, linespacing=1.4)
    style.save(fig, OUT / "shap-bars.svg", "Average size of each feature's SHAP value",
               "Horizontal bars, longest at the top: login change, last survey score, feature adoption, open tickets and the plan indicators carry most of the signal; "
               "tenure, contract value and the industry indicators carry little. Bars for login change, feature adoption and open tickets are teal because a customer-success team can act on them.")


def main(work):
    extract_files(work)
    sys.path.insert(0, str(work))
    import churn_data
    import reference_solution as m
    parts = m.make_splits(churn_data.generate())
    model = m.fit_model(parts[0], parts[1])
    calibrator = m.fit_calibrator(model, parts[2])
    windows()
    utility_curve(m, parts, calibrator)
    reliability(m, parts)
    shap_bars(m, parts, model)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(Path(sys.argv[1]).resolve())
