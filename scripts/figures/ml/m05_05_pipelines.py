"""Figures of content/ml/05-feature-engineering-and-feature-stores/05-sklearn-pipelines-and-column-transformers.

Needs numpy, pandas, matplotlib and scikit-learn. The numbers on the pictures are computed here from the same programs the lesson shows, and checked against the
captured outputs of those programs (pass the path of leak_measure.out.txt as the first argument, and mixed_table_small.out.txt as the second), so the pictures and
the text are the same run.

    python scripts/figures/ml/m05_05_pipelines.py leak_measure.out.txt mixed_table_small.out.txt
"""
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch, Rectangle
from sklearn.compose import ColumnTransformer
from sklearn.datasets import load_breast_cancer
from sklearn.feature_selection import SelectKBest, f_classif
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from style import AMBER, AMBER_TEXT, CARD_EDGE, INK, MUTED, PAPER, RED, RULE, SUBTLE, TINT

OUT = style.ROOT / "content/ml/05-feature-engineering-and-feature-stores/05-sklearn-pipelines-and-column-transformers/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"


def box(ax, x, y, w, h, text, fill=PAPER, edge=SUBTLE, size=12, color=INK, weight="normal"):
    """A rounded box with centred text, in data coordinates of an axis that spans 0-100 by 0-100."""
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0,rounding_size=1.6", facecolor=fill, edgecolor=edge, linewidth=1.4, zorder=3))
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", fontsize=size, color=color, fontweight=weight, zorder=4, linespacing=1.3)


def arrow(ax, x0, y0, x1, y1, color=MUTED):
    ax.add_patch(FancyArrowPatch((x0, y0), (x1, y1), arrowstyle="-|>", mutation_scale=14, linewidth=1.6, color=color, zorder=2, shrinkA=0, shrinkB=0))


def canvas(fig, rect):
    ax = fig.add_axes(rect)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis("off")
    return ax


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_folds():
    """Which rows the preprocessing is fitted on, in each of five folds: all of them (leak) or the training folds only."""
    fig = style.new_figure(7.4, 7.2)
    style.heading(fig, "Where the preprocessing learns its numbers", "One strip per fold. Amber = the rows that fold is scored on.")
    ax = canvas(fig, [0.04, 0.03, 0.92, 0.85])
    ax.set_ylim(-16, 100)
    seg, x0 = 15.0, 14.0

    def panel(top, title, subtitle, leaky):
        ax.text(0, top, title, fontsize=13, fontweight="bold", color=RED if leaky else BLUE, va="top")
        ax.text(0, top - 5.2, subtitle, fontsize=12, color=MUTED, va="top")
        for fold in range(5):
            y = top - 17 - fold * 7.2
            ax.text(x0 - 1.5, y + 2.6, f"fold {fold + 1}", ha="right", va="center", fontsize=12, color=MUTED)
            for part in range(5):
                held = part == fold
                ax.add_patch(Rectangle((x0 + part * seg, y), seg - 0.8, 5.2, facecolor=AMBER if held else GREY, edgecolor="none", zorder=3))
            # the bracket: the rows the scaler or the feature selector looked at
            if leaky:
                ax.plot([x0, x0 + 5 * seg - 0.8], [y - 1.0, y - 1.0], color=RED, linewidth=2.6, solid_capstyle="butt", zorder=4)
            else:
                spans = [(x0 + p * seg, x0 + (p + 1) * seg - 0.8) for p in range(5) if p != fold]
                for a, b in spans:
                    ax.plot([a, b], [y - 1.0, y - 1.0], color=BLUE, linewidth=2.6, solid_capstyle="butt", zorder=4)

    panel(100, "Scaled or selected first, then cross-validated", "The fit looks at every row, test fold included.", True)
    panel(47, "Inside a Pipeline", "The fit looks at the training folds only; the amber rows are never seen.", False)
    ax.plot([x0, x0 + 8], [-6.0, -6.0], color=RED, linewidth=2.6, solid_capstyle="butt")
    ax.text(x0 + 10, -6.0, "rows the preprocessing was fitted on (leaky)", va="center", fontsize=12, color=MUTED)
    ax.plot([x0, x0 + 8], [-11.5, -11.5], color=BLUE, linewidth=2.6, solid_capstyle="butt")
    ax.text(x0 + 10, -11.5, "rows the preprocessing was fitted on (correct)", va="center", fontsize=12, color=MUTED)
    style.save(fig, OUT / "preprocessing-fit-rows.svg", "Which rows the preprocessing is fitted on, with and without a Pipeline",
               "Two panels of five strips, one strip per cross-validation fold, each cut into five parts with one part in amber for the rows the fold is scored on. In the first panel a red line "
               "runs under all five parts of every strip: scaling or choosing features before the folds means the fit saw the amber rows. In the second panel a blue line runs under the four "
               "grey parts only: inside a Pipeline the fit never sees the amber rows.")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def leak_runs():
    """The two experiments of leak_measure.py, per seed."""
    X, y = load_breast_cancer(return_X_y=True)
    model = LogisticRegression(max_iter=1000)
    scale_gap, scale_leaky, scale_ok = [], [], []
    for seed in range(30):
        cv = StratifiedKFold(5, shuffle=True, random_state=seed)
        a = cross_val_score(model, StandardScaler().fit_transform(X), y, cv=cv).mean()
        b = cross_val_score(make_pipeline(StandardScaler(), model), X, y, cv=cv).mean()
        scale_leaky.append(a)
        scale_ok.append(b)
        scale_gap.append(a - b)
    sel_leaky, sel_ok = [], []
    for seed in range(30):
        rng = np.random.default_rng(seed)
        Xn = rng.normal(size=(100, 2000))
        yn = rng.permutation([0, 1] * 50)
        cv = StratifiedKFold(5, shuffle=True, random_state=seed)
        sel_leaky.append(cross_val_score(model, SelectKBest(f_classif, k=20).fit_transform(Xn, yn), yn, cv=cv).mean())
        sel_ok.append(cross_val_score(make_pipeline(SelectKBest(f_classif, k=20), model), Xn, yn, cv=cv).mean())
    return np.array(scale_gap), np.array(scale_leaky), np.array(scale_ok), np.array(sel_leaky), np.array(sel_ok)


def figure_leaks(captured):
    gap, s_leaky, s_ok, c_leaky, c_ok = leak_runs()
    text = Path(captured).read_text(encoding="utf-8")
    assert f"scaled first   : accuracy {s_leaky.mean():.4f}" in text, "the figure no longer matches leak_measure.out.txt (scaling)"
    assert f"chosen first   : accuracy {c_leaky.mean():.3f}" in text, "the figure no longer matches leak_measure.out.txt (selection)"
    assert f"inside pipeline: accuracy {c_ok.mean():.3f}" in text, "the figure no longer matches leak_measure.out.txt (selection, pipeline)"

    fig = style.new_figure(7.4, 6.4)
    style.heading(fig, "Two leaks, same model, same folds", "Each dot is one run: 30 different fold splits, or 30 different tables.")
    rng = np.random.default_rng(1)

    ax = fig.add_axes([0.13, 0.60, 0.82, 0.19])
    ax.axvline(0, color=MUTED, linewidth=1.2, linestyle=(0, (4, 3)), zorder=1)
    ax.scatter(gap * 100, rng.uniform(-0.35, 0.35, len(gap)), s=34, color=BLUE, alpha=0.85, zorder=3, linewidths=0)
    ax.set_xlim(-0.5, 0.5)
    ax.set_ylim(-0.7, 0.7)
    ax.set_yticks([])
    ax.spines["left"].set_visible(False)
    ax.set_xlabel("accuracy when scaled first, minus inside the pipeline (percentage points)")
    fig.text(0.04, 0.855, "Scaling before the split: 569 real tumours, 30 columns", fontsize=13, fontweight="bold", color=INK)
    fig.text(0.04, 0.825, f"Mean gap {gap.mean() * 100:+.2f} points, from {gap.min() * 100:+.2f} to {gap.max() * 100:+.2f}. A fifth of a point at most, in either direction.", fontsize=12, color=MUTED)

    ax = fig.add_axes([0.13, 0.12, 0.82, 0.27])
    ax.axvline(0.5, color=MUTED, linewidth=1.2, linestyle=(0, (4, 3)), zorder=1)
    for row, (values, colour) in enumerate(((c_ok, BLUE), (c_leaky, RED))):
        ax.scatter(values, row + rng.uniform(-0.28, 0.28, len(values)), s=34, color=colour, alpha=0.85, zorder=3, linewidths=0)
        ax.plot([values.mean()] * 2, [row - 0.38, row + 0.38], color=INK, linewidth=2.2, zorder=4)
    ax.set_ylim(-0.6, 1.6)
    ax.set_yticks([0, 1])
    ax.set_yticklabels(["inside the\npipeline", "chosen\nfirst"])
    ax.set_xlim(0.3, 1.0)
    ax.set_xlabel("cross-validated accuracy (the truth is 0.5)")
    ax.text(0.5, 1.58, "coin flips", ha="center", va="bottom", fontsize=12, color=MUTED)
    fig.text(0.04, 0.475, "Choosing features before the split: 100 rows, 2,000 noise columns", fontsize=13, fontweight="bold", color=INK)
    fig.text(0.04, 0.445, f"Mean {c_leaky.mean():.2f} when chosen first, {c_ok.mean():.2f} inside the pipeline. Bars mark the means.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "two-leaks-measured.svg", "Scaling before the split barely changes accuracy; choosing features before it invents skill",
               f"Top panel: 30 dots for the difference in cross-validated accuracy between scaling a whole real table first and scaling inside a Pipeline, on 569 breast tumours; every dot lies within "
               f"{abs(gap).max() * 100:.2f} percentage points of zero. Bottom panel: 30 dots each for choosing 20 of 2,000 pure-noise columns before cross-validation (mean accuracy {c_leaky.mean():.2f}) "
               f"and inside a Pipeline (mean {c_ok.mean():.2f}), where the true accuracy is 0.5.")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_columns(captured):
    nan = np.nan
    table = pd.DataFrame({
        "age": [34, nan, 51, 28, 45, 39, nan, 62], "days_since_login": [2, 9, 14, 1, 5, 21, 3, 7],
        "plan": ["basic", "premium", "standard", "basic", "standard", "basic", "premium", "standard"],
        "device": ["ios", "android", "web", np.nan, "ios", "web", "ios", "android"],
    })
    prep = ColumnTransformer([
        ("num", make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), ["age", "days_since_login"]),
        ("cat", make_pipeline(SimpleImputer(strategy="constant", fill_value="missing"), OneHotEncoder(sparse_output=False)), ["plan", "device"]),
    ])
    out = prep.fit_transform(table)
    widths = [prep.named_transformers_["num"].transform(table[["age", "days_since_login"]]).shape[1],
              prep.named_transformers_["cat"].transform(table[["plan", "device"]]).shape[1]]
    assert f"input shape {table.shape} -> output shape {out.shape}" in Path(captured).read_text(encoding="utf-8"), "the figure no longer matches mixed_table_small.out.txt"

    fig = style.new_figure(7.4, 6.9)
    style.heading(fig, "A ColumnTransformer routes columns by name", "The eight-customer table: 4 columns in, 9 columns out.")
    ax = canvas(fig, [0.04, 0.03, 0.92, 0.85])
    box(ax, 8, 84, 40, 12, "age, days_since_login\nnumbers, some missing", fill=TINT, edge=AMBER)
    box(ax, 52, 84, 40, 12, "plan, device\nwords, one missing", fill=TINT, edge=AMBER)
    arrow(ax, 28, 84, 28, 74)
    arrow(ax, 72, 84, 72, 74)
    box(ax, 8, 54, 40, 20, "num\n1. fill gaps with the\ntraining median\n2. subtract the training\nmean, divide by spread", size=12)
    box(ax, 52, 54, 40, 20, "cat\n1. fill gaps with\nthe word 'missing'\n2. one 0/1 column\nper word seen", size=12)
    arrow(ax, 28, 54, 28, 44)
    arrow(ax, 72, 54, 72, 44)
    box(ax, 8, 32, 40, 12, f"{widths[0]} columns", fill=PAPER, edge=BLUE, weight="bold")
    box(ax, 52, 32, 40, 12, f"{widths[1]} columns", fill=PAPER, edge=BLUE, weight="bold")
    arrow(ax, 28, 32, 40, 22)
    arrow(ax, 72, 32, 60, 22)
    box(ax, 25, 10, 50, 12, f"side by side: {out.shape[1]} columns", fill=AMBER, edge=AMBER_TEXT, weight="bold")
    arrow(ax, 50, 10, 50, 3)
    ax.text(50, 0, "then the model", ha="center", va="top", fontsize=12, color=MUTED, clip_on=False)
    style.save(fig, OUT / "column-transformer-routes.svg", "A ColumnTransformer sends numeric and text columns down different paths and joins the results",
               f"A top-down diagram. The two numeric columns age and days_since_login go to a block that fills gaps with the training median and standardises, giving {widths[0]} columns. "
               f"The two word columns plan and device go to a block that fills gaps with the word missing and one-hot encodes, giving {widths[1]} columns. The blocks are joined side by side into {out.shape[1]} columns that feed the model.")


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_serving():
    fig = style.new_figure(7.4, 6.4)
    style.heading(fig, "Two copies of the preprocessing, or one object", "What stands between the training table and a live request.")
    ax = canvas(fig, [0.04, 0.03, 0.92, 0.85])
    ax.text(0, 98, "Two copies", fontsize=13, fontweight="bold", color=RED, va="top")
    box(ax, 0, 74, 44, 14, "notebook script\nfills, scales, encodes", fill=PAPER, edge=RED)
    box(ax, 56, 74, 44, 14, "service rewrite\nfills, scales, encodes", fill=PAPER, edge=RED)
    ax.text(50, 81, "must\nagree", ha="center", va="center", fontsize=12, color=RED, linespacing=1.2)
    arrow(ax, 22, 74, 22, 63)
    arrow(ax, 78, 74, 78, 63)
    box(ax, 0, 49, 44, 14, "model sees training\nnumbers", fill=PAPER, edge=SUBTLE)
    box(ax, 56, 49, 44, 14, "model sees request\nnumbers", fill=PAPER, edge=SUBTLE)
    ax.text(50, 42, "any difference is a silent change in what the model is asked", ha="center", va="top", fontsize=12, color=MUTED)
    ax.plot([0, 100], [34, 34], color=RULE, linewidth=1.4)
    ax.text(0, 30, "One object", fontsize=13, fontweight="bold", color=BLUE, va="top")
    box(ax, 0, 6, 28, 14, "fit once\non training rows", fill=PAPER, edge=BLUE, size=12)
    box(ax, 36, 6, 28, 14, "one file\n(joblib)", fill=TINT, edge=AMBER, size=12)
    box(ax, 72, 6, 28, 14, "load, then\npredict(rows)", fill=PAPER, edge=BLUE, size=12)
    arrow(ax, 28, 13, 36, 13)
    arrow(ax, 64, 13, 72, 13)
    style.save(fig, OUT / "two-copies-or-one-object.svg", "Two copies of the preprocessing can disagree; one fitted Pipeline cannot",
               "Top: a notebook script and a service rewrite each fill, scale and encode, so the model sees training numbers in one place and request numbers in the other, and any difference is silent. "
               "Bottom: one Pipeline is fitted once on the training rows, saved as one file and loaded where the requests arrive, so the same learned numbers are used.")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    figure_folds()
    figure_leaks(sys.argv[1])
    figure_columns(sys.argv[2])
    figure_serving()
