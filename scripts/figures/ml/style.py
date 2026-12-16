"""The look of the machine-learning figures: one palette, one card, one way to save, so every chart in content/ml is from the same family
(docs/IMAGES.md has the rules: SVG, a rounded card of its own so it reads in light and dark, text 13 px or more at 560 px wide, a title and a
description, under 200 KB).

Run a figure script with any Python that has numpy, matplotlib (and statsmodels where the script says so):

    python scripts/figures/ml/m03_00_ols.py

The scripts write into the module's own images/ folder. Nothing here is random: a figure drawn twice is the same file.
"""
import re
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch

INK = "#16181c"
MUTED = "#575c65"
SUBTLE = "#8a9099"
RULE = "#cdcdc5"
PAPER = "#fbfbf9"
CARD_EDGE = "#e4e4de"
TINT = "#f3ece1"
AMBER = "#e9a053"
AMBER_TEXT = "#9a4f06"
RED = "#a3301c"

ROOT = Path(__file__).resolve().parents[3]


def setup():
    """Chart defaults. 12 pt text in a 7 in wide figure is 13 px when the picture is shown 560 px wide."""
    plt.rcParams.update({
        "svg.fonttype": "path",
        "svg.hashsalt": "backend-roadmap-ml",
        "font.family": "DejaVu Sans",
        "font.size": 12,
        "axes.edgecolor": SUBTLE,
        "axes.labelcolor": INK,
        "axes.titlecolor": INK,
        "axes.facecolor": "none",
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.linewidth": 1.1,
        "axes.labelsize": 12,
        "xtick.color": MUTED,
        "ytick.color": MUTED,
        "xtick.labelsize": 12,
        "ytick.labelsize": 12,
        "text.color": INK,
        "grid.color": CARD_EDGE,
        "grid.linewidth": 1.0,
        "lines.solid_capstyle": "round",
    })


def new_figure(width, height):
    """A figure whose own background is the card: a rounded rectangle, so the picture is the same on the light and the dark theme."""
    fig = plt.figure(figsize=(width, height))
    fig.patch.set_visible(False)
    card = FancyBboxPatch((0.004, 0.004), 0.992, 0.992, boxstyle="round,pad=0,rounding_size=0.025", transform=fig.transFigure,
                          facecolor=PAPER, edgecolor=CARD_EDGE, linewidth=1.5, zorder=-10)
    fig.add_artist(card)
    return fig


def heading(fig, title, subtitle=None):
    """The card's one-line title, top left, and an optional line under it."""
    fig.text(0.04, 0.965, title, ha="left", va="top", fontsize=14, fontweight="bold", color=INK)
    if subtitle:
        fig.text(0.04, 0.925, subtitle, ha="left", va="top", fontsize=12, color=MUTED)


def save(fig, path, title, desc):
    """Write the SVG, drop matplotlib's metadata, and give the root the role, title and description the image rules ask for."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, format="svg", transparent=True, metadata={"Date": None, "Creator": None})
    plt.close(fig)
    svg = path.read_text(encoding="utf-8")
    svg = re.sub(r"<metadata>.*?</metadata>\s*", "", svg, flags=re.S)
    esc = lambda s: s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    svg = svg.replace("<svg ", '<svg role="img" ', 1)
    svg = re.sub(r"(<svg [^>]*>)", lambda m: m.group(1) + f"\n <title>{esc(title)}</title>\n <desc>{esc(desc)}</desc>", svg, count=1)
    path.write_text(svg, encoding="utf-8", newline="\n")
    print(f"wrote {path.relative_to(ROOT)}  {path.stat().st_size / 1024:.0f} KB")
