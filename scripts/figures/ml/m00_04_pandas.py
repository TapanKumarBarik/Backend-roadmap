"""Figures of content/ml/00-python-data-stack-and-eda/04-pandas-series-dataframes-and-indexing.

Needs numpy, matplotlib and scikit-learn. Every number in the pictures is read from the captured output of the lesson's programs (the folder that holds
w2_read_csv.out.txt, p2_read_cost.out.txt and p4_select_align.out.txt is the first argument), so the pictures and the text are the same runs.
The strip of patient numbers is drawn from the diabetes table itself.

    python scripts/figures/ml/m00_04_pandas.py path/to/folder [guess sort groups cost]
"""
import ast
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import matplotlib.pyplot as plt
import style
from matplotlib.patches import FancyBboxPatch, Rectangle
from sklearn.datasets import load_diabetes
from style import AMBER, AMBER_TEXT, INK, MUTED, RED, SUBTLE

OUT = style.ROOT / "content/ml/00-python-data-stack-and-eda/04-pandas-series-dataframes-and-indexing/images"
style.setup()
TEAL = "#1d7f72"
BLUE = "#2b5f8a"
GOOD_FILL, BAD_FILL = "#dcefe9", "#f3d7d0"


def read(folder, name):
    return (Path(folder) / name).read_text(encoding="utf-8").splitlines()


def guess(folder):
    lines = read(folder, "w2_read_csv.out.txt")
    first_rows, dtypes = [], []
    for i, line in enumerate(lines):
        if line.startswith("== 1.") or line.startswith("== 2."):
            first_rows.append(lines[i + 2].split())  # lines[i + 1] is the header
        if line.strip().startswith("dtypes:"):
            dtypes.append(ast.literal_eval(line.split("dtypes:")[1].strip()))
    names = ["gene", "clone_id", "sample_id", "zip", "country"]
    guessed, declared = first_rows[0][1:6], first_rows[1][1:6]
    file_text = declared  # the declared read keeps every cell as the file wrote it
    fig = style.new_figure(7.4, 4.9)
    style.heading(fig, "The first row of the file, as three reads see it", "Green: the value in the file survives. Red: read_csv changed it")
    ax = fig.add_axes([0.03, 0.03, 0.94, 0.80])
    ax.set_xlim(0, 7.4)
    ax.set_ylim(0, 6.2)
    ax.axis("off")
    x0, w, rowh = 0.1, 1.44, 0.95
    rows = [("in the file", file_text, None), ("default read_csv", guessed, dtypes[0]), ("declared types", declared, dtypes[1])]
    for j, name in enumerate(names):
        ax.text(x0 + j * w + w / 2, 5.95, name, ha="center", va="center", fontsize=12, fontweight="bold", color=INK)
    for i, (label, values, dt) in enumerate(rows):
        y = 4.1 - i * 1.7
        ax.text(0.1, y + rowh + 0.22, label, ha="left", va="center", fontsize=12, fontweight="bold", color=MUTED)
        for j, name in enumerate(names):
            same = values[j] == file_text[j]
            fill = GOOD_FILL if same else BAD_FILL
            ax.add_patch(FancyBboxPatch((x0 + j * w + 0.04, y), w - 0.08, rowh, boxstyle="round,pad=0,rounding_size=0.08", facecolor=fill,
                                        edgecolor=TEAL if same else RED, linewidth=1.4))
            ax.text(x0 + j * w + w / 2, y + rowh * (0.64 if dt else 0.5), values[j], ha="center", va="center", fontsize=12, color=INK)
            if dt:
                ax.text(x0 + j * w + w / 2, y + rowh * 0.27, dt[name], ha="center", va="center", fontsize=12, color=MUTED)
    style.save(fig, OUT / "csv-guess-by-column.svg", "What read_csv does to the first row of a file of identifiers",
               f"The first data row of a small CSV file as it is in the file ({', '.join(file_text)}), as the default read_csv returns it ({', '.join(guessed)}: "
               "the clone id is the float 2.310009e+19, the sample id 7, the ZIP code 2134, and the country NA is missing) and with the types declared, which returns every cell as written.")


def sort(folder):
    lines = read(folder, "p4_select_align.out.txt")
    i = next(k for k, line in enumerate(lines) if line.startswith("== 1."))
    table = lines[i + 9: i + 15]
    ranked = []
    for row in table:
        idx, age, bmi = row.split()
        ranked.append((int(idx), float(bmi)))
    text = "\n".join(lines)
    iloc3 = re.search(r"iloc\[0:3\] has patients (\[[^\]]*\])", text)[1]
    loc3 = re.search(r"(?<!i)loc\[0:3\] has patients (\[[^\]]*\])", text)[1]
    fig = style.new_figure(7.4, 4.8)
    style.heading(fig, "After sorting by bmi, label 0 is no longer position 0", "The first six of the 442 diabetes patients, lowest bmi first")
    ax = fig.add_axes([0.03, 0.03, 0.94, 0.80])
    ax.set_xlim(0, 7.4)
    ax.set_ylim(0, 6.2)
    ax.axis("off")
    cw = 1.05
    x0 = 0.55
    ax.text(0.05, 4.95, "label", fontsize=12, color=MUTED, va="center")
    ax.text(0.05, 3.65, "position", fontsize=12, color=MUTED, va="center", rotation=0)
    for p, (label, bmi) in enumerate(ranked):
        x = x0 + 0.35 + p * cw
        hl = (p == 0, label == 0)
        edge = BLUE if hl[0] else (AMBER_TEXT if hl[1] else SUBTLE)
        fill = "#dbe7f1" if hl[0] else ("#f6d9b0" if hl[1] else "white")
        ax.add_patch(FancyBboxPatch((x + 0.03, 3.95), cw - 0.1, 0.95, boxstyle="round,pad=0,rounding_size=0.08", facecolor=fill, edgecolor=edge, linewidth=2 if any(hl) else 1.2))
        ax.text(x + cw / 2 - 0.02, 4.55, str(label), ha="center", va="center", fontsize=16, fontweight="bold", color=INK)
        ax.text(x + cw / 2 - 0.02, 4.2, f"bmi {bmi}", ha="center", va="center", fontsize=12, color=MUTED)
        ax.text(x + cw / 2 - 0.02, 3.55, str(p), ha="center", va="center", fontsize=12, color=INK)
    first_x = x0 + 0.35 + cw / 2 - 0.02
    zero_x = x0 + 0.35 + 5 * cw + cw / 2 - 0.02
    ax.text(first_x, 2.85, ".iloc[0]", ha="center", va="center", fontsize=12, fontweight="bold", color=BLUE)
    ax.text(zero_x, 2.85, ".loc[0]", ha="center", va="center", fontsize=12, fontweight="bold", color=AMBER_TEXT)
    ax.text(0.05, 1.7, f".iloc[0:3] gives patients {iloc3}", fontsize=12, color=INK, va="center")
    ax.text(0.05, 1.05, f".loc[0:3] gives {'no rows' if loc3 == '[]' else 'patients ' + loc3}: label 0 sits after label 3", fontsize=12, color=INK, va="center")
    ax.text(0.05, 0.4, "a label slice follows the order of the rows, not of the numbers", fontsize=12, color=MUTED, va="center")
    style.save(fig, OUT / "loc-iloc-after-sort.svg", "Row labels and row positions after sorting",
               f"Six patients of the diabetes table sorted by bmi, lowest first: patient labels {[r[0] for r in ranked]} sit at positions 0 to 5. iloc[0] is patient {ranked[0][0]}; "
               f"loc[0] is patient 0, at position 5. iloc[0:3] gives patients {iloc3}; loc[0:3] gives {'no rows' if loc3 == '[]' else loc3}, because label 0 comes after label 3.")


def groups(folder):
    text = "\n".join(read(folder, "p4_select_align.out.txt"))
    n1, n2 = (int(v) for v in re.search(r"group sizes \(sex 1, sex 2\): (\d+) (\d+)", text).groups())
    rows, nan = (int(v) for v in re.search(r"aligned on patient numbers: (\d+) rows, (\d+) of them NaN", text).groups())
    frame = load_diabetes(scaled=False, as_frame=True).frame
    sex = frame["sex"].to_numpy()
    fig = style.new_figure(7.4, 4.1)
    style.heading(fig, "Subtracting two groups aligns on patient numbers", "Every patient belongs to one group only, so no label is on both sides")
    ax = fig.add_axes([0.2, 0.36, 0.76, 0.46])
    for k, (code, colour, n) in enumerate(((1, BLUE, n1), (2, AMBER, n2))):
        ids = [i for i in range(len(sex)) if sex[i] == code]
        ax.eventplot(ids, lineoffsets=1.0 - k, linelengths=0.7, colors=colour, linewidths=1.0)
    ax.set_xlim(-6, 448)
    ax.set_ylim(-0.6, 1.6)
    ax.set_yticks([1, 0])
    ax.set_yticklabels([f"sex 1\n{n1} patients", f"sex 2\n{n2} patients"])
    ax.set_xlabel("patient number (the index)")
    ax.spines["left"].set_visible(False)
    ax.tick_params(axis="y", length=0)
    fig.text(0.04, 0.17, f"group 1 - group 2 has {rows} rows and {nan} of them are NaN:", fontsize=12, color=RED, fontweight="bold")
    fig.text(0.04, 0.09, "no patient number is in both groups, so no pair matches.", fontsize=12, color=RED, fontweight="bold")
    style.save(fig, OUT / "groups-share-no-labels.svg", "Two groups of patients share no index labels",
               f"The 442 patient numbers of the diabetes table, drawn once for the {n1} patients with sex 1 and once for the {n2} with sex 2. No patient number appears in both, "
               f"so subtracting one group's bmi Series from the other's gives {rows} rows of which {nan} are NaN.")


def cost(folder):
    lines = read(folder, "p2_read_cost.out.txt")
    rows = []
    for line in lines[1:4]:
        m = re.match(r"(.+?)\s+([\d.]+) s$", line)
        rows.append((m[1].strip(), float(m[2])))
    fig = style.new_figure(7.4, 3.5)
    style.heading(fig, "Reading a million rows of the sample file", "Seconds on this machine; six columns, six million cells")
    ax = fig.add_axes([0.40, 0.18, 0.55, 0.58])
    names = ["a loop, one cell at a time", "read_csv, guessing", "read_csv, declared"]
    vals = [r[1] for r in rows]
    colours = [RED, TEAL, BLUE]
    ys = [2, 1, 0]
    ax.barh(ys, vals, color=colours, height=0.6)
    ax.set_yticks(ys)
    ax.set_yticklabels(names)
    ax.set_xlabel("seconds")
    ax.set_xlim(0, max(vals) * 1.2)
    for y, v in zip(ys, vals):
        ax.text(v + max(vals) * 0.02, y, f"{v:.2f} s", va="center", fontsize=12, color=INK)
    style.save(fig, OUT / "read-cost.svg", "Three ways to read a million-row CSV file",
               f"Reading a million-row file with six columns on this machine took {vals[0]:.2f} seconds with a Python loop that looks at every cell, {vals[1]:.2f} seconds with pandas read_csv "
               f"guessing the types, and {vals[2]:.2f} seconds with read_csv with the types declared.")


if __name__ == "__main__":
    folder = sys.argv[1]
    which = sys.argv[2:] or ["guess", "sort", "groups", "cost"]
    for name in which:
        globals()[name](folder)
