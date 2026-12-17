"""Figures of content/ml/02-math-for-machine-learning/08-information-theory-entropy-kl-and-cross-entropy.

Needs numpy, scipy, scikit-learn and matplotlib, and webapp/src/lib/play/ml/letterModels.js (written by m02_08_letter_models.py). Numbers on the pictures are read
from the captured output of the lesson's programs:

    python scripts/figures/ml/m02_08_information.py w1_entropy.out.txt w2_languages.out.txt w4_modes.out.txt
"""
import re
import sys
from pathlib import Path

import numpy as np
from scipy.stats import gaussian_kde, norm
from sklearn.datasets import load_iris

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from style import AMBER, INK, MUTED, RED

OUT = style.ROOT / "content/ml/02-math-for-machine-learning/08-information-theory-entropy-kl-and-cross-entropy/images"
style.setup()
BLUE = "#2b5f8a"
GREY = "#b8c3cf"
SUBTLE = "#8a9099"
SYMBOLS = " abcdefghijklmnopqrstuvwxyz"


def need(text, pattern):
    m = re.search(pattern, text)
    if not m:
        raise SystemExit(f"not found in the captured output: {pattern}")
    return m.groups()


def english_model():
    js = (style.ROOT / "webapp/src/lib/play/ml/letterModels.js").read_text(encoding="utf-8")
    row = re.search(r"English: \[([^\]]*)\]", js).group(1)
    return np.array([float(v) for v in row.split(",")])


def letters(w1):
    t = Path(w1).read_text(encoding="utf-8")
    h1, = need(t, r"letter frequencies only, H\(X\)\s+([\d.]+)")
    uniform, = need(t, r"log2\(27\)\s+([\d.]+)")
    n, = need(t, r"^([\d,]+) characters")
    p = english_model()
    order = np.argsort(-p)
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "Letters are far from equally likely", "Alice in Wonderland, first 60% of the book, 27 symbols")
    ax = fig.add_axes([0.1, 0.3, 0.86, 0.46])
    labels = ["_" if SYMBOLS[i] == " " else SYMBOLS[i] for i in order]
    ax.bar(range(27), p[order], color=[AMBER if SYMBOLS[i] == " " else BLUE for i in order], zorder=3)
    ax.axhline(1 / 27, color=RED, linewidth=1.6, linestyle=(0, (4, 3)), zorder=4)
    ax.text(26.5, 1 / 27 + 0.006, "all equal: 1/27", ha="right", fontsize=12, color=RED)
    ax.set_xticks(range(27))
    ax.set_xticklabels(labels, fontsize=11)
    ax.set_ylabel("share of characters")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    fig.text(0.04, 0.13, f"Entropy of the whole book's frequencies: {h1} bits per character,", fontsize=12, color=MUTED)
    fig.text(0.04, 0.08, f"against {uniform} bits if every symbol were equally likely.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "letter-frequencies.svg", "Frequency of each of 27 symbols in Alice's Adventures in Wonderland",
               f"Bars for the 27 symbols from most to least common, the space first at {p.max():.3f}, against a dashed line at 1/27. The entropy of the frequencies is {h1} bits per character, against {uniform} for equal frequencies.")


def ladder(w1):
    t = Path(w1).read_text(encoding="utf-8")
    rows = re.findall(r"^(uniform over 27 symbols, log2\(27\)|letter frequencies only, H\(X\)|given the previous letter, H\(X2 \| X1\)|given the previous two, H\(X3 \| X1, X2\)|bz2 compressed size|lzma compressed size)\s+([\d.]+)$", t, flags=re.M)
    assert len(rows) == 6
    names = ["all\nequal", "letter\nfrequencies", "previous\nletter", "previous\ntwo", "bz2", "lzma"]
    vals = [float(v) for _, v in rows]
    fig = style.new_figure(7.4, 4.9)
    style.heading(fig, "Context makes letters cheaper", "Bits per character of the same text under six models")
    ax = fig.add_axes([0.1, 0.3, 0.86, 0.46])
    ax.bar(range(6), vals, color=[GREY, BLUE, BLUE, BLUE, AMBER, AMBER], zorder=3)
    for i, v in enumerate(vals):
        ax.text(i, v + 0.07, f"{v:.3f}", ha="center", fontsize=12)
    ax.set_xticks(range(6))
    ax.set_xticklabels(names, fontsize=11)
    ax.set_ylim(0, 5.5)
    ax.set_ylabel("bits per character")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    fig.text(0.04, 0.12, "Entropy estimates from 135,509 characters are biased low for long contexts.", fontsize=12, color=MUTED)
    fig.text(0.04, 0.07, "Shannon (1951) put English near 1 bit per letter with 100 letters of context.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "context-bits.svg", "Bits per character of English text under six models",
               "Bars: " + ", ".join(f"{n.replace(chr(10), ' ')} {v:.3f}" for n, v in zip(names, vals)) + " bits per character.")


def languages(w2):
    t = Path(w2).read_text(encoding="utf-8")
    kl = t.split("KL divergence D(text || model)")[1].split("== a second")[0]
    rows = re.findall(r"^(English|German|French|Spanish)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)$", kl, flags=re.M)
    assert len(rows) == 4
    m = np.array([[float(x) for x in r[1:]] for r in rows])
    names = [r[0] for r in rows]
    acc = re.findall(r"^\s*(\d+)\s+([\d.]+)$", t.split("lowest cross-entropy")[1], flags=re.M)
    fig = style.new_figure(7.4, 5.0)
    style.heading(fig, "KL divergence between languages' letter models", "Rows: the text. Columns: the model used to code it. Bits per character.")
    ax = fig.add_axes([0.2, 0.3, 0.6, 0.5])
    im = ax.imshow(m, cmap="Oranges", vmin=0, vmax=0.6)
    for i in range(4):
        for j in range(4):
            ax.text(j, i, f"{m[i, j]:.3f}", ha="center", va="center", fontsize=12, color=INK)
    ax.set_xticks(range(4))
    ax.set_xticklabels(names, fontsize=11)
    ax.set_yticks(range(4))
    ax.set_yticklabels(names, fontsize=11)
    ax.xaxis.tick_top()
    for sp in ax.spines.values():
        sp.set_visible(False)
    fig.text(0.04, 0.13, f"The diagonal is nearly 0: a language is its own best model. KL is not symmetric:", fontsize=12, color=MUTED)
    fig.text(0.04, 0.08, f"English coded as German costs {m[0, 1]:.3f}, German coded as English {m[1, 0]:.3f}.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "language-kl.svg", "KL divergence from each language's held-out text to each language's letter model",
               "A four by four grid of KL divergences in bits per character. " + " ".join(f"Text {n} under the models English, German, French, Spanish: " + ", ".join(f"{v:.3f}" for v in row) + "." for n, row in zip(names, m)))
    xs = [int(a) for a, _ in acc]
    ys = [float(b) for _, b in acc]
    fig = style.new_figure(7.4, 4.6)
    style.heading(fig, "Language identification by lowest cross-entropy", "Random snippets, four languages, models fitted on other parts of the books")
    ax = fig.add_axes([0.1, 0.28, 0.86, 0.5])
    ax.plot(xs, ys, color=RED, marker="o", linewidth=2.4, markersize=7)
    for x, y in zip(xs, ys):
        ax.annotate(f"{y:.3f}", (x, y), textcoords="offset points", xytext=(0, -20), ha="center", fontsize=12)
    ax.axhline(0.25, color=SUBTLE, linestyle=(0, (4, 3)), linewidth=1.4)
    ax.text(xs[-1], 0.27, "guessing: 0.25", ha="right", fontsize=12, color=MUTED)
    ax.set_xscale("log")
    ax.set_xticks(xs)
    ax.set_xticklabels([str(x) for x in xs])
    ax.set_ylim(0, 1.05)
    ax.set_xlabel("snippet length (characters)")
    ax.set_ylabel("accuracy")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    fig.text(0.04, 0.1, "Only letter frequencies are used: more characters, more evidence.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "language-id-accuracy.svg", "Accuracy of language identification against snippet length",
               "Accuracy of picking the language whose letter model gives the lowest cross-entropy, against snippet length on a logarithmic axis: " + ", ".join(f"{y:.3f} at {x} characters" for x, y in zip(xs, ys)) + ", with guessing at 0.25.")


def modes(w4):
    t = Path(w4).read_text(encoding="utf-8")
    fmu, fsd, fkl = (float(v) for v in need(t, r"forward KL\(P\|\|Q\) fit: mean ([\d.]+), sd ([\d.]+), KL ([\d.]+)"))
    fits = re.findall(r"start \[[\d., ]+\]: mean ([\d.]+), sd ([\d.]+), KL\(Q\|\|P\) ([\d.]+)", t)
    seto = [(float(a), float(b), float(c)) for a, b, c in fits if float(a) < 3][0]
    big = [(float(a), float(b), float(c)) for a, b, c in fits if float(a) > 3][0]
    x = load_iris().data[:, 2]
    grid = np.linspace(-1, 9, 1001)
    dx = grid[1] - grid[0]
    p = gaussian_kde(x, bw_method=0.1)(grid)
    p /= p.sum() * dx
    fig = style.new_figure(7.4, 5.2)
    style.heading(fig, "One bell curve for two humps: forward and reverse KL", "Petal length of 150 iris flowers (kernel density estimate)")
    ax = fig.add_axes([0.1, 0.3, 0.86, 0.46])
    ax.fill_between(grid, p, color=GREY, alpha=0.8, linewidth=0, label="data")
    ax.plot(grid, norm.pdf(grid, fmu, fsd), color=RED, linewidth=2.4, label=f"forward KL fit (mean {fmu:.2f}, sd {fsd:.2f})")
    ax.plot(grid, norm.pdf(grid, big[0], big[1]), color=BLUE, linewidth=2.4, label=f"reverse KL fit, larger hump (mean {big[0]:.2f}, sd {big[1]:.2f})")
    ax.plot(grid, norm.pdf(grid, seto[0], seto[1]), color=BLUE, linewidth=2.4, linestyle=(0, (4, 3)), label=f"reverse KL fit, small hump (mean {seto[0]:.2f})")
    ax.set_xlim(0, 8)
    ax.set_ylim(0, 2.2)
    ax.set_xlabel("petal length (cm)")
    ax.set_ylabel("density")
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    ax.legend(loc="upper right", frameon=False, fontsize=11)
    fig.text(0.04, 0.12, "Forward KL stretches one curve over both humps and the empty gap between", fontsize=12, color=MUTED)
    fig.text(0.04, 0.07, "them (no flower is 2.0 to 3.0 cm). Reverse KL settles on one hump.", fontsize=12, color=MUTED)
    style.save(fig, OUT / "forward-reverse-kl.svg", "Normal curves fitted to the petal lengths of 150 iris flowers by forward and by reverse KL divergence",
               f"A grey density with a tall narrow hump near 1.5 cm and a broad hump from 3 to 7 cm. The forward-KL normal curve has mean {fmu:.2f} and sd {fsd:.2f}, a wide curve centred between the humps. The reverse-KL fits are a narrow curve on the small hump (mean {seto[0]:.2f}) or a curve on the larger hump (mean {big[0]:.2f}, sd {big[1]:.2f}).")


if __name__ == "__main__":
    letters(sys.argv[1])
    ladder(sys.argv[1])
    languages(sys.argv[2])
    modes(sys.argv[3])
