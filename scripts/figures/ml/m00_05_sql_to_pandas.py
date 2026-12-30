"""Figures of content/ml/00-python-data-stack-and-eda/05-sql-to-pandas-for-backend-engineers.

Needs numpy, pandas and matplotlib (SQLite comes with Python). The lesson's own small shop (shop.py) is written by the lesson, so this script takes it from
the lesson's code block, runs the same queries in SQLite and pandas, and draws what it measured:

    python scripts/figures/ml/m00_05_sql_to_pandas.py WORKDIR     # WORKDIR is created; writes images/*.svg into the module

Nothing here is random: the tables are fixed lists, so a figure drawn twice is the same file.
"""
import re
import sys
import warnings
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import style
from matplotlib.patches import FancyBboxPatch
from style import AMBER, AMBER_TEXT, INK, MUTED, RED, RULE, SUBTLE, TINT

MODULE = style.ROOT / "content/ml/00-python-data-stack-and-eda/05-sql-to-pandas-for-backend-engineers"
OUT = MODULE / "images"
style.setup()
TEAL = "#1d7f72"
BLUE = "#2b5f8a"
warnings.simplefilter("ignore")


def extract_files(work):
    """Write shop.py from the lesson's python block, found by the docstring on its first line."""
    work.mkdir(parents=True, exist_ok=True)
    text = (MODULE / "README.md").read_text(encoding="utf-8")
    for block in re.findall(r"```python\n(.*?)```", text, flags=re.S):
        if block.startswith('"""shop.py'):
            (work / "shop.py").write_text(block, encoding="utf-8", newline="\n")
            return
    raise SystemExit("shop.py is not in the lesson")


def box(ax, x, y, w, h, text, face, edge, color=INK, size=12, weight="normal", family=None):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0,rounding_size=0.012", facecolor=face, edgecolor=edge, linewidth=1.3))
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", fontsize=size, color=color, fontweight=weight, family=family)


def clause_order(s):
    """One question run through the clauses in order: how many rows or groups are left after each step, in SQLite and in pandas."""
    con = s.connect()
    customers, orders = s.frames(con)
    n = lambda text: con.execute(text).fetchone()[0]
    paid = orders[orders["status"] == "paid"]
    grouped = paid.groupby("customer_id")["amount"].sum()
    steps = [
        ("FROM orders", "orders", n("SELECT COUNT(*) FROM orders"), len(orders), "rows"),
        ("WHERE status = 'paid'", "orders[orders.status == 'paid']", n("SELECT COUNT(*) FROM orders WHERE status = 'paid'"), len(paid), "rows"),
        ("GROUP BY customer_id", ".groupby('customer_id')['amount'].sum()",
         n("SELECT COUNT(*) FROM (SELECT 1 FROM orders WHERE status = 'paid' GROUP BY customer_id)"), len(grouped), "groups"),
        ("HAVING SUM(amount) > 100", "totals[totals > 100]",
         n("SELECT COUNT(*) FROM (SELECT 1 FROM orders WHERE status = 'paid' GROUP BY customer_id HAVING SUM(amount) > 100)"), int((grouped > 100).sum()), "groups"),
        ("ORDER BY total DESC", ".sort_values(ascending=False)", None, None, "same groups"),
        ("LIMIT 1", ".head(1)", 1, 1, "row"),
    ]
    fig = style.new_figure(7.0, 5.2)
    style.heading(fig, "One query, clause by clause", "How many rows or groups are left after each step, in SQLite and in pandas")
    ax = fig.add_axes([0.02, 0.03, 0.96, 0.82])
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")
    h, gap = 0.12, 0.034
    y = 1 - h
    for i, (clause, call, a, b, unit) in enumerate(steps):
        box(ax, 0.00, y, 0.29, h, clause, TINT, AMBER, family="DejaVu Sans Mono", size=10)
        box(ax, 0.32, y, 0.45, h, call, "#ffffff", RULE, family="DejaVu Sans Mono", size=9.5 if len(call) < 36 else 8.5)
        if a is None:
            label, face, edge, color = "no change", "#ffffff", RULE, MUTED
        elif a == b:
            label, face, edge, color = f"{a} {unit}", "#e5f2ef", TEAL, INK
        else:
            label, face, edge, color = f"SQL {a} {unit}\npandas {b}", "#f7e6e1", RED, INK
        box(ax, 0.80, y, 0.20, h, label, face, edge, color=color, size=11 if "\n" not in label else 10.5)
        if i < len(steps) - 1:
            ax.annotate("", xy=(0.15, y - gap + 0.004), xytext=(0.15, y - 0.004), arrowprops=dict(arrowstyle="-|>", color=SUBTLE, lw=1.4))
        y -= h + gap
    style.save(fig, OUT / "clause-order.svg", "One query run clause by clause, in SQLite and in pandas",
               "Six steps from FROM to LIMIT, each with its pandas call and the number of rows or groups left. The counts agree at every step except the grouping, where SQLite keeps a group for the missing customer id and pandas drops it by default: 7 groups against 6.")
    return steps


def join_counts(s):
    con = s.connect()
    customers, orders = s.frames(con)
    kinds = [("INNER", "inner", "JOIN"), ("LEFT", "left", "LEFT JOIN"), ("RIGHT", "right", "RIGHT JOIN"), ("FULL", "outer", "FULL OUTER JOIN")]
    sql_rows, pd_rows = [], []
    for name, how, kw in kinds:
        sql_rows.append(con.execute(f"SELECT COUNT(*) FROM orders o {kw} customers c ON o.customer_id = c.customer_id").fetchone()[0])
        pd_rows.append(len(orders.merge(customers, on="customer_id", how=how)))
    fig = style.new_figure(7.0, 4.2)
    style.heading(fig, "Rows after each join", "orders (12 rows) with customers (6 rows), on customer_id")
    ax = fig.add_axes([0.10, 0.13, 0.86, 0.66])
    x = np.arange(len(kinds))
    ax.bar(x - 0.19, sql_rows, 0.36, color=BLUE, label="SQLite")
    ax.bar(x + 0.19, pd_rows, 0.36, color=AMBER, label="pandas merge")
    for xi, (a, b) in enumerate(zip(sql_rows, pd_rows)):
        ax.text(xi - 0.19, a + 0.3, str(a), ha="center", fontsize=12, color=INK)
        ax.text(xi + 0.19, b + 0.3, str(b), ha="center", fontsize=12, color=INK)
    ax.set_xticks(x)
    ax.set_xticklabels([k[0] for k in kinds])
    ax.set_ylim(0, 16.5)
    ax.set_yticks([0, 5, 10, 15])
    ax.set_ylabel("rows")
    ax.legend(frameon=False, loc="upper left", fontsize=12, ncol=2)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    style.save(fig, OUT / "join-row-counts.svg", "Rows after each join type, SQLite against pandas",
               f"Grouped bars for inner, left, right and full outer joins of the 12 orders with the 6 customers. SQLite and pandas give the same counts: {sql_rows[0]}, {sql_rows[1]}, {sql_rows[2]} and {sql_rows[3]}.")
    return sql_rows, pd_rows


def null_grid(s):
    """Eleven small operations, each run in SQLite and in pandas with its default, and whether the two agree."""
    con = s.connect()
    customers, orders = s.frames(con)
    one = lambda text: con.execute(text).fetchone()[0]
    rows = []

    def add(name, a, b, unit=""):
        """Keep the raw results, so that 'same' is a comparison and not a label."""
        shown = lambda v: ("NULL" if v is None else str(v)) + (f" {unit.rstrip('s') if v == 1 else unit}" if unit and not isinstance(v, str) else "")
        rows.append((name, shown(a), shown(b), (a is None and isinstance(b, float) and b != b) or a == b))

    refunded = orders.loc[orders["status"] == "refunded", "amount"]
    add("WHERE amount = NULL", one("SELECT COUNT(*) FROM orders WHERE amount = NULL"), int((orders["amount"] == np.nan).sum()), "rows")
    add("COUNT(*) against len()", one("SELECT COUNT(*) FROM orders"), len(orders))
    add("COUNT(amount) against count()", one("SELECT COUNT(amount) FROM orders"), int(orders["amount"].count()))
    add("AVG(amount) against mean()", one("SELECT AVG(amount) FROM orders"), float(orders["amount"].mean()))
    add("SUM of only-missing values", one("SELECT SUM(amount) FROM orders WHERE status = 'refunded'"), float(refunded.sum()))
    add("region != 'north'", one("SELECT COUNT(*) FROM customers WHERE region != 'north'"), int((customers["region"] != "north").sum()), "rows")
    add("NOT IN, list holds a NULL", one("SELECT COUNT(*) FROM customers WHERE customer_id NOT IN (SELECT customer_id FROM orders)"),
        int((~customers["customer_id"].isin(orders["customer_id"])).sum()), "rows")
    add("GROUP BY a missing key", one("SELECT COUNT(*) FROM (SELECT 1 FROM customers GROUP BY region)"), int(customers.groupby("region").ngroups), "groups")
    first_sql = con.execute("SELECT name FROM customers ORDER BY region, name").fetchone()[0]
    first_pd = customers.sort_values(["region", "name"]).iloc[0]["name"]
    add("ORDER BY region: first row", first_sql, first_pd)
    con.execute("CREATE TABLE a (k INTEGER)")
    con.execute("CREATE TABLE b (k INTEGER)")
    con.executemany("INSERT INTO a VALUES (?)", [(1,), (None,)])
    con.executemany("INSERT INTO b VALUES (?)", [(None,), (1,)])
    la, lb = s.sql(con, "SELECT * FROM a"), s.sql(con, "SELECT * FROM b")
    add("join on keys that are NULL", one("SELECT COUNT(*) FROM a JOIN b ON a.k = b.k"), len(la.merge(lb, on="k")), "rows")
    add("running sum over a NULL", 200.0, float(orders[orders["customer_id"] == 1]["amount"].cumsum().iloc[2]))
    fig = style.new_figure(7.0, 6.3)
    style.heading(fig, "Where SQL and pandas defaults differ", "Eleven small checks on the shop tables, each run in both")
    ax = fig.add_axes([0.02, 0.02, 0.96, 0.84])
    ax.set_xlim(0, 1)
    ax.set_ylim(0, len(rows) + 1)
    ax.axis("off")
    ax.text(0.01, len(rows) + 0.45, "check", fontsize=12, color=MUTED, fontweight="bold", va="center")
    ax.text(0.47, len(rows) + 0.45, "SQLite", fontsize=12, color=MUTED, fontweight="bold", va="center")
    ax.text(0.68, len(rows) + 0.45, "pandas default", fontsize=12, color=MUTED, fontweight="bold", va="center")
    agree = []
    for i, (name, a, b, same) in enumerate(rows):
        y = len(rows) - 1 - i + 0.5
        agree.append(same)
        ax.add_patch(FancyBboxPatch((0.0, y - 0.42), 1.0, 0.84, boxstyle="round,pad=0,rounding_size=0.01", facecolor="#e5f2ef" if same else "#f7e6e1", edgecolor="none", alpha=0.8))
        ax.text(0.01, y, name, fontsize=11.5, va="center", color=INK)
        ax.text(0.47, y, a, fontsize=11.5, va="center", color=INK, family="DejaVu Sans Mono")
        ax.text(0.68, y, b, fontsize=11.5, va="center", color=INK, family="DejaVu Sans Mono")
        ax.text(0.99, y, "same" if same else "differs", fontsize=11.5, va="center", ha="right", color=TEAL if same else RED, fontweight="bold")
    style.save(fig, OUT / "null-vs-nan.svg", "SQL NULL against pandas NaN: eleven checks",
               "A table of eleven checks, each run in SQLite and in pandas with default settings. Equality with a missing value, the two counts and the mean agree. The sum of only-missing values, not-equal, NOT IN with a NULL, grouping on a missing key, the position of missing values when sorting, joining on missing keys and a running sum differ.")
    return rows, agree


def merge_growth(s):
    """Duplicate the customer rows of customers 1 and 3 k times and count the rows an inner merge gives, against the sum of left rows times right rows."""
    con = s.connect()
    customers, orders = s.frames(con)
    ks = list(range(1, 7))
    measured, formula, revenue = [], [], []
    left_counts = orders["customer_id"].value_counts()
    for k in ks:
        extra = pd_concat([customers] + [customers[customers["customer_id"].isin([1, 3])]] * (k - 1))
        merged = orders.merge(extra, on="customer_id")
        measured.append(len(merged))
        right_counts = extra["customer_id"].value_counts()
        formula.append(int(sum(left_counts[key] * right_counts[key] for key in left_counts.index if key in right_counts.index)))
        revenue.append(float(merged["amount"].sum()))
    fig = style.new_figure(7.0, 4.4)
    style.heading(fig, "A key that is not unique multiplies rows", "Customers 1 and 3 stored k times each; inner merge with orders")
    ax = fig.add_axes([0.11, 0.15, 0.85, 0.63])
    ax.plot(ks, measured, "-o", color=BLUE, linewidth=2.4, markersize=8, label="rows after pandas merge")
    ax.plot(ks, formula, "x", color=RED, markersize=11, markeredgewidth=2.2, label="sum of (left rows x right rows)")
    for k, m in zip(ks, measured):
        ax.text(k, m + 2.6, str(m), ha="center", fontsize=12, color=INK)
    ax.set_xlabel("copies of the rows of customers 1 and 3")
    ax.set_ylabel("rows")
    ax.set_xticks(ks)
    ax.set_ylim(0, max(measured) * 1.3)
    ax.legend(frameon=False, loc="upper left", fontsize=12)
    ax.grid(True, axis="y")
    ax.set_axisbelow(True)
    style.save(fig, OUT / "merge-row-growth.svg", "Rows after a merge when the right keys repeat",
               f"With one copy of each customer the inner merge has {measured[0]} rows. With {ks[-1]} copies of customers 1 and 3 it has {measured[-1]}. The crosses, the sum over keys of left rows times right rows, sit on the measured points every time.")
    return measured, formula, revenue


def main(work):
    extract_files(work)
    sys.path.insert(0, str(work))
    import shop as s

    global pd_concat
    pd_concat = s.pd.concat
    for step in clause_order(s):
        print(step)
    print(join_counts(s))
    for row in null_grid(s)[0]:
        print(row)
    print(merge_growth(s))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(Path(sys.argv[1]).resolve())
