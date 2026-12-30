# SQL to pandas for Backend Engineers

## What You Will Learn

- Write the pandas form of a SQL query (`WHERE`, `ORDER BY`, `GROUP BY` with `HAVING`, `DISTINCT`, `CASE`, the four joins and window functions) and prove it by running both on one table and asserting that the two results are equal.
- Name, and reproduce with a number, the seven places where a SQL `NULL` and a pandas `NaN` give different answers: a `!=` filter, a sum of nothing, a `NOT IN` with a missing value, a group key, a sort position, a join key and a running sum.
- Predict, by hand, how many rows a join returns from the number of rows each key has on each side, and stop a merge that multiplies rows with `validate=`.

## Before You Start

- [Pandas Series, DataFrames and Indexing](../04-pandas-series-dataframes-and-indexing/README.md) for what a DataFrame and its index are.
- [Pandas Wrangling: groupby, merge, pivot, Reshaping, and Windows](../05-pandas-groupby-merge-pivot-and-windows/README.md) for the pandas side of this lesson in depth. This lesson is the translation table between that one and the SQL you already write.
- You can read a `SELECT ... FROM ... WHERE ... GROUP BY` query and have used a `JOIN`. Who this is for: engineers who think in SQL and now meet a table as a DataFrame.

## How to Read This Lesson

| Level | Sections | Reading time | You will be able to |
|---|---|---|---|
| Core | In 60 Seconds, 1 to 5 | about 11 minutes | Run one query as SQL, as a loop and as pandas, read the clause-by-clause table, and count the rows a join will give by hand |
| Hands-on | 6 to 13 and Practice | about 19 minutes of reading, plus running the programs | Translate every everyday clause, spot the NULL and NaN differences, guard a merge, tell an index from a column and decide where work should run |
| Advanced | 14 and the advanced practice | about 2 minutes, optional | Use pandas' nullable types to get SQL's three-valued logic |

Reading time counts the prose at 210 words a minute (the figure the site uses), with code and its output left out.

## In 60 Seconds

SQL and pandas describe the same operations (filter rows, group them, join tables, number rows inside a group), but they differ in their defaults, and the differences are all about missing values and keys. A pandas line that looks like your SQL can return a different number without raising an error. The remedy is mechanical: put the table in SQLite and in pandas, write the query in both, and assert that the two results are equal before you trust the pandas. On one table of 12 orders and 6 customers, with the awkward rows kept in (two missing amounts, a missing customer id, a customer with no orders, an order for a customer that does not exist), the two agree on the counts, the mean and `DISTINCT`, and differ on seven everyday operations.

| What you ask for | SQL | pandas (default) |
|---|---|---|
| Rows where `region != 'north'`, one region is missing | 3 rows | 4 rows |
| Sum of values that are all missing | `NULL` | `0.0` |
| Customers `NOT IN` a list that holds a `NULL` | 0 rows | 1 row |
| Groups when one group key is missing | 4 groups | 3 groups |
| Inner join on keys that are missing on both sides | 1 row | 2 rows |

> [!TIP]
> **The Golden Rule of Translating SQL to pandas:** Translate by meaning, not by keyword, and prove each translation: run the SQL and the pandas on the same table, assert the results are equal, and look hardest at the rows where something is missing or a key repeats.

---

## Why This Matters (Core)

A backend engineer arrives at data work with a precise idea of what a query means, and pandas hands them a different grammar for the same ideas. The grammar is easy; the defaults are what hurt. `groupby` silently drops the rows whose key is missing, `merge` matches a missing key with a missing key, `sum` of nothing is 0, and the key you grouped by moves into the index. None of them raises an error. A report built on them is wrong by a few rows or a few percent, and nobody sees it, because the pandas line reads like the SQL line.

This lesson uses the tool you already trust to check the tool you are learning: SQLite ships with Python, runs the SQL, and gives the answer to compare against. Every translation below is run, asserted equal or shown to differ, and the output is pasted from that run.

---

## 1. Build It Up: One GROUP BY Three Ways (Core)

The question: for each order status, how many orders are there, how many have an amount, and what is the total?

**By hand.** There are 12 orders. Nine are `paid` and all nine have an amount (120, 80, 45, 45, 300, 25, 90, 70 and 15), which add up to 790. Two are `pending`: one has an amount (60) and one does not. One is `refunded` and has no amount. So the answer is three rows: paid 9, 9, 790; pending 2, 1, 60; refunded 1, 0, and a total of *nothing*. What a total of nothing is will matter in a moment.

**The slow way, then the one-line way.** The program computes the answer twice on the same 12 orders: once as a SQL query run by `sqlite3` and once as a plain Python loop that does exactly what `GROUP BY` does (split the rows into groups, apply a function to each group, combine the results). It uses only the standard library, so you can run it here.

```python
"""first_example.py: one GROUP BY, written as SQL and as a plain-Python loop, on the same 12 orders. Standard library only."""
import sqlite3

# order_id, customer_id, amount (None = not recorded), status
orders = [
    (10, 1, 120.0, "paid"), (11, 1, 80.0, "paid"), (12, 1, None, "refunded"), (13, 2, 45.0, "paid"),
    (14, 2, 45.0, "paid"), (15, 3, 300.0, "paid"), (16, 3, 60.0, "pending"), (17, 4, 25.0, "paid"),
    (18, 5, 90.0, "paid"), (19, 5, None, "pending"), (20, 7, 70.0, "paid"), (21, None, 15.0, "paid"),
]

con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE orders (order_id INTEGER, customer_id INTEGER, amount REAL, status TEXT)")
con.executemany("INSERT INTO orders VALUES (?, ?, ?, ?)", orders)

# the SQL way
query = "SELECT status, COUNT(*), COUNT(amount), SUM(amount) FROM orders GROUP BY status ORDER BY status"
print("SQL:")
for row in con.execute(query):
    print("  ", row)

# the loop way: split into groups, then apply, then combine
groups = {}
for _, _, amount, status in orders:
    groups.setdefault(status, []).append(amount)
by_hand = []
for status in sorted(groups):
    amounts = groups[status]
    known = [a for a in amounts if a is not None]
    by_hand.append((status, len(amounts), len(known), sum(known) if known else None))
print("loop:")
for row in by_hand:
    print("  ", row)

assert by_hand == con.execute(query).fetchall()
print("the loop and the query agree")
```

Output:

```text
SQL:
   ('paid', 9, 9, 790.0)
   ('pending', 2, 1, 60.0)
   ('refunded', 1, 0, None)
loop:
   ('paid', 9, 9, 790.0)
   ('pending', 2, 1, 60.0)
   ('refunded', 1, 0, None)
the loop and the query agree
```

*Try it.* *Predict:* what does the loop print for the total of the `refunded` group if the last tuple is written `sum(known)` without the `if known else None`? *Run:* delete the condition and run the block. *Explain:* a sum over an empty list is 0 in Python, and the assertion then fails, because SQL's `SUM` of no values is `NULL`, not 0. This is the first of the differences you will meet, and it is the difference between a total of zero and a total that does not exist.

The loop is what every `GROUP BY` does underneath. Section 3 writes it as one pandas call, and section 6 onwards translates the rest of SQL the same way.

---

## 2. The Shop and the Test Helper (Core)

Every program from here on starts with `from shop import *`. The file builds one small shop, loads it into SQLite and reads it back into pandas, and defines `same(from_sql, from_pandas)`: the lesson's test. It compares the two results with pandas' own frame comparison, so a translation that is almost right fails with the first difference it finds.

```python
"""shop.py: one small shop, loaded twice: into an in-memory SQLite database and into pandas.
Every program of the lesson starts with `from shop import *`. The helper `same` is the lesson's test: it runs a pair of results
through pandas' own frame comparison, so a translation that is almost right fails with the first difference it finds."""
import sqlite3

import pandas as pd

# customer_id, name, region (None = unknown), plan
CUSTOMERS = [
    (1, "Asha", "north", "pro"),
    (2, "Ben", "north", "free"),
    (3, "Chen", "south", "pro"),
    (4, "Dara", "south", "free"),
    (5, "Eli", None, "pro"),
    (6, "Fay", "west", "free"),
]
# order_id, customer_id (None = unknown), amount (None = not recorded), status, ordered_on
ORDERS = [
    (10, 1, 120.0, "paid", "2025-01-03"),
    (11, 1, 80.0, "paid", "2025-01-20"),
    (12, 1, None, "refunded", "2025-02-02"),
    (13, 2, 45.0, "paid", "2025-01-05"),
    (14, 2, 45.0, "paid", "2025-02-11"),
    (15, 3, 300.0, "paid", "2025-01-09"),
    (16, 3, 60.0, "pending", "2025-02-14"),
    (17, 4, 25.0, "paid", "2025-01-30"),
    (18, 5, 90.0, "paid", "2025-02-01"),
    (19, 5, None, "pending", "2025-02-20"),
    (20, 7, 70.0, "paid", "2025-02-03"),
    (21, None, 15.0, "paid", "2025-02-04"),
]


def connect():
    con = sqlite3.connect(":memory:")
    con.execute("CREATE TABLE customers (customer_id INTEGER, name TEXT, region TEXT, plan TEXT)")
    con.execute("CREATE TABLE orders (order_id INTEGER, customer_id INTEGER, amount REAL, status TEXT, ordered_on TEXT)")
    con.executemany("INSERT INTO customers VALUES (?, ?, ?, ?)", CUSTOMERS)
    con.executemany("INSERT INTO orders VALUES (?, ?, ?, ?, ?)", ORDERS)
    return con


def sql(con, text):
    """Run a query and return the result as a DataFrame."""
    return pd.read_sql_query(text, con)


def frames(con):
    """The same two tables, read back from the database, so the pandas side starts from exactly what SQL stores."""
    return sql(con, "SELECT * FROM customers"), sql(con, "SELECT * FROM orders")


def same(from_sql, from_pandas, by=None):
    """Assert the two results hold the same rows. `by` lists columns to sort both on first (when the order is not the point)."""
    a, b = from_sql.copy(), from_pandas.copy()
    if by:
        a = a.sort_values(by, kind="stable")
        b = b.sort_values(by, kind="stable")
    a, b = a.reset_index(drop=True), b.reset_index(drop=True)
    pd.testing.assert_frame_equal(a, b, check_dtype=False)
    print(f"same: {len(a)} rows x {len(a.columns)} columns")
```

The tables are meant to be awkward. `customers` has a customer with no region (Eli) and one with no orders (Fay). `orders` has two amounts that are missing (orders 12 and 19), an order for customer 7 who is not in `customers`, and an order whose customer id is missing. Versions used for every output in this lesson:

```python
"""versions.py: what every output of this lesson was produced with."""
import sqlite3
import sys

import numpy as np
import pandas as pd

print("Python", sys.version.split()[0], "| SQLite", sqlite3.sqlite_version, "| NumPy", np.__version__, "| pandas", pd.__version__)
```

```text
Python 3.13.14 | SQLite 3.50.4 | NumPy 2.6.0 | pandas 3.1.2
```

One thing already differs on the way in: `orders.customer_id` has a missing value, so pandas reads it as `float64` (1.0, 2.0, ...), while SQLite stores integers and `NULL`. Section 9 measures this.

---

## 3. The Same Query in pandas (Core)

Here is the section 1 query, now with a `HAVING`, written in SQL and in pandas on the shop table, and asserted equal.

```python
"""p_group_having.py: GROUP BY with aggregates and HAVING, as SQL and as pandas."""
from shop import *

con = connect()
customers, orders = frames(con)

a = sql(con, """
    SELECT status, COUNT(*) AS n_orders, COUNT(amount) AS n_amounts, ROUND(AVG(amount), 2) AS avg_amount, MAX(amount) AS biggest
    FROM orders
    GROUP BY status
    HAVING COUNT(*) >= 2
    ORDER BY status""")
print(a)

grouped = (orders.groupby("status")                      # GROUP BY
           .agg(n_orders=("order_id", "size"),           # COUNT(*)
                n_amounts=("amount", "count"),           # COUNT(amount): counts non-missing values
                avg_amount=("amount", "mean"),           # AVG(amount): skips missing values
                biggest=("amount", "max"))
           .reset_index())                               # the key was moved into the index; SQL has it as a column
b = grouped[grouped["n_orders"] >= 2].assign(avg_amount=lambda t: t["avg_amount"].round(2))   # HAVING is a filter AFTER the groupby
same(a, b, by="status")

# WHERE runs before GROUP BY, HAVING after: filter on a column of the groups, not of the rows
w = sql(con, "SELECT status, COUNT(*) AS n FROM orders WHERE amount >= 50 GROUP BY status ORDER BY status")
x = orders[orders["amount"] >= 50].groupby("status").size().rename("n").reset_index()
same(w, x)
print(w)
```

```text
    status  n_orders  n_amounts  avg_amount  biggest
0     paid         9          9       87.78    300.0
1  pending         2          1       60.00     60.0
same: 2 rows x 5 columns
same: 2 rows x 2 columns
    status  n
0     paid  5
1  pending  1
```

Read the pandas side clause by clause.

- `groupby("status")` is `GROUP BY status`. `.agg(n_orders=("order_id", "size"), ...)` names each output column and says which input column and which function make it: `size` counts rows (`COUNT(*)`), `count` counts the non-missing values (`COUNT(amount)`), `mean` is `AVG`, `max` is `MAX`.
- `.reset_index()` is there because the group key moved into the index. SQL has no such place; its result is just columns. Section 11 comes back to this.
- `HAVING` is a boolean filter on the grouped frame: it removes groups after they are built. `WHERE` removes rows before they are grouped. The second pair of results shows the difference: the same condition `amount >= 50` used as `WHERE` counts 5 paid and 1 pending order, because it removed rows first.

**Predict.** If you wrote the `HAVING COUNT(*) >= 2` as `orders[orders["order_id"] >= 2]` before the groupby, what would you get? (Answer below.)

<details>
<summary>Answer to Predict</summary>

Every order id is at least 10, so no row is removed, and all three groups survive, including `refunded` with its single order. The filter has to be applied to the grouped frame (`grouped[grouped["n_orders"] >= 2]`), because the quantity it tests, the group's size, does not exist until after the grouping.

</details>

---

## 4. The Clauses in the Order They Take Effect (Core)

SQL is written `SELECT ... FROM ... WHERE ... GROUP BY ... HAVING ... ORDER BY ... LIMIT`, but it takes effect in another order: first the tables and joins, then `WHERE`, then `GROUP BY`, then `HAVING`, then the output columns and window functions, then `ORDER BY`, then `LIMIT`. A pandas chain is written in the order it runs, which is why a translation reads the SQL from the middle outwards. The program measures four of those orderings, each as a number that would be different if the order were different.

```python
"""p_clause_order.py: the order in which the clauses take effect, measured: each step changes the next step's input."""
from shop import *

con = connect()
customers, orders = frames(con)

one = lambda text: con.execute(text).fetchone()[0]

# 1. WHERE runs before GROUP BY: it decides which rows are counted
print("rows counted by GROUP BY status after WHERE amount >= 50:", one("SELECT SUM(n) FROM (SELECT COUNT(*) AS n FROM orders WHERE amount >= 50 GROUP BY status)"), "of", len(orders))
# 2. HAVING runs after GROUP BY: it decides which groups are kept (the rows inside are all counted)
print("rows counted by GROUP BY status HAVING COUNT(*) >= 2:", one("SELECT SUM(n) FROM (SELECT COUNT(*) AS n FROM orders GROUP BY status HAVING COUNT(*) >= 2)"))
# 3. a window function runs after WHERE: it only sees the rows that survived
print("SUM(amount) OVER () with no WHERE:", one("SELECT SUM(amount) OVER () FROM orders LIMIT 1"),
      "| with WHERE status = 'paid':", one("SELECT SUM(amount) OVER () FROM orders WHERE status = 'paid' LIMIT 1"),
      "| pandas, filter first then sum:", orders[orders["status"] == "paid"]["amount"].sum())
# 4. ORDER BY runs before LIMIT: the 2 biggest, not the first 2 rows sorted
first_two_sorted = sorted([r[0] for r in con.execute("SELECT amount FROM orders WHERE amount IS NOT NULL LIMIT 2")], reverse=True)
biggest_two = [r[0] for r in con.execute("SELECT amount FROM orders WHERE amount IS NOT NULL ORDER BY amount DESC LIMIT 2")]
print("first 2 rows then sorted:", first_two_sorted, "| sorted then first 2:", biggest_two)
pandas_first_two_sorted = orders.dropna(subset=["amount"]).head(2).sort_values("amount", ascending=False)["amount"].tolist()
pandas_biggest_two = orders.dropna(subset=["amount"]).sort_values("amount", ascending=False).head(2)["amount"].tolist()
print("pandas: head then sort:", pandas_first_two_sorted, "| sort then head:", pandas_biggest_two)
```

```text
rows counted by GROUP BY status after WHERE amount >= 50: 6 of 12
rows counted by GROUP BY status HAVING COUNT(*) >= 2: 11
SUM(amount) OVER () with no WHERE: 850.0 | with WHERE status = 'paid': 790.0 | pandas, filter first then sum: 790.0
first 2 rows then sorted: [120.0, 80.0] | sorted then first 2: [300.0, 120.0]
pandas: head then sort: [120.0, 80.0] | sort then head: [300.0, 120.0]
```

- `WHERE` runs before `GROUP BY`: only 6 of the 12 rows reach the grouping when the condition is `amount >= 50`.
- `HAVING` runs after it: 11 of the 12 rows are in the groups that survive (the single `refunded` row's group is removed).
- A window function runs after `WHERE`: `SUM(amount) OVER ()` is 850 without a filter and 790 once only paid orders are left.
- `ORDER BY` runs before `LIMIT`: the two biggest amounts are 300 and 120, not the first two rows (120 and 80) put in order. pandas gives the same two answers in the same two orders of operation.

![A column of six boxes for FROM, WHERE, GROUP BY, HAVING, ORDER BY and LIMIT, each with the pandas call beside it and the rows or groups left after the step. All counts agree except the grouping, where SQL has 7 groups and pandas 6.](images/clause-order.svg)

*One query, clause by clause (figure script `m00_05_sql_to_pandas.py`).*

The figure runs one question through the steps: paid orders, totalled by customer, customers with a total over 100, the biggest one. The counts agree at every step but one. At `GROUP BY customer_id` SQLite has 7 groups and pandas 6, because SQLite keeps a group for the order whose customer id is missing and pandas drops it. That is the subject of section 9.

---

## 5. By Hand: How Many Rows Will a Join Give? (Core)

**The problem.** You join `orders` to `customers` on `customer_id`. Before running it, how many rows should come back?

**The numbers.** Count the rows each key has on each side.

| customer_id | Rows in `orders` | Rows in `customers` |
|---|---:|---:|
| 1 | 3 | 1 |
| 2 | 2 | 1 |
| 3 | 2 | 1 |
| 4 | 1 | 1 |
| 5 | 2 | 1 |
| 6 | 0 | 1 |
| 7 | 1 | 0 |
| missing | 1 | 0 |

**The formula.** Every row on the left with key $k$ is paired with every row on the right with key $k$. For an inner join:

$$\text{rows} = \sum_{k} l_k \, r_k$$

| Symbol | Meaning |
|---|---|
| $k$ | A key value that occurs on both sides |
| $l_k$ | The number of rows with key $k$ on the left (`orders`) |
| $r_k$ | The number of rows with key $k$ on the right (`customers`) |

**Substitution.** $3 \cdot 1 + 2 \cdot 1 + 2 \cdot 1 + 1 \cdot 1 + 2 \cdot 1 = 10$. Keys 6, 7 and the missing one have a zero on one side, so they add nothing. A left join adds the left rows with no partner (customer 7's order and the order with no customer: 2 more, 12 in all). A right join adds the right rows with no partner (customer 6: 1 more, 11). A full outer join adds both (13).

**Questions to answer before you run anything:**

- If `customers` held customer 1 twice, how many rows would the inner join have?
- What is the smallest and the largest number of rows an inner join of these two tables can return, if every key on the right is unique?
- What does the formula say if the keys are unique on both sides?

**Predict**, then open the answers.

<details>
<summary>Answers</summary>

With customer 1 twice: $3 \cdot 2 + 2 + 2 + 1 + 2 = 13$, three rows more than before, because each of the three orders is now paired with two customer rows. If the right keys are unique, every left row meets at most one partner, so the inner join has at most 12 rows (the number of orders) and at least 0. If the keys are unique on both sides, each $l_k r_k$ is 0 or 1 and the result is the number of keys the two sides share.

</details>

**Run.** Section 7 runs all four joins and prints 10, 12, 11 and 13 in SQLite and in pandas, and section 10 puts a duplicate in the right table and checks the formula against the real row count.

---

## 6. The Everyday Translations: SELECT, WHERE, ORDER BY, DISTINCT, CASE (Hands-on)

### SELECT, WHERE, ORDER BY, LIMIT

```python
"""p_select_where.py: SELECT, WHERE, ORDER BY and LIMIT, as SQL and as pandas, with the same rows asserted."""
from shop import *

con = connect()
customers, orders = frames(con)

# SQL: the three biggest paid orders of at least 50, biggest first (ties broken by order_id so the order is fixed)
a = sql(con, """
    SELECT order_id, customer_id, amount
    FROM orders
    WHERE status = 'paid' AND amount >= 50
    ORDER BY amount DESC, order_id
    LIMIT 3""")
print(a)

# pandas: the same four clauses, in the order they run
b = (orders[(orders["status"] == "paid") & (orders["amount"] >= 50)]   # WHERE
     .sort_values(["amount", "order_id"], ascending=[False, True])     # ORDER BY
     .head(3)                                                         # LIMIT
     [["order_id", "customer_id", "amount"]])                         # SELECT
same(a, b)

# the same filter in the query string style
c = (orders.query("status == 'paid' and amount >= 50")
     .sort_values(["amount", "order_id"], ascending=[False, True]).head(3)[["order_id", "customer_id", "amount"]])
same(a, c)

# SELECT a derived column: SQL expression against a new column
d = sql(con, "SELECT order_id, amount * 1.2 AS with_tax FROM orders WHERE order_id < 14 ORDER BY order_id")
e = orders[orders["order_id"] < 14].assign(with_tax=lambda t: t["amount"] * 1.2)[["order_id", "with_tax"]]
same(d, e)
print(d)
```

```text
   order_id  customer_id  amount
0        15            3   300.0
1        10            1   120.0
2        18            5    90.0
same: 3 rows x 3 columns
same: 3 rows x 3 columns
same: 4 rows x 2 columns
   order_id  with_tax
0        10     144.0
1        11      96.0
2        12       NaN
3        13      54.0
```

| SQL | pandas | Careful |
|---|---|---|
| `WHERE a AND b` | `df[(mask_a) & (mask_b)]` or `df.query("a and b")` | Each condition needs its own brackets; Python's `and` raises a `ValueError` ("The truth value of a Series is ambiguous") |
| `ORDER BY x DESC, y` | `sort_values(["x", "y"], ascending=[False, True])` | Without a second key, rows with equal `x` come out in no promised order, in either tool |
| `LIMIT n` | `head(n)` | After the sort, as in section 4 |
| `SELECT a, b` | `df[["a", "b"]]` | The double brackets make a DataFrame; a single pair makes a Series |
| `SELECT amount * 1.2 AS with_tax` | `assign(with_tax=lambda t: t["amount"] * 1.2)` | A missing amount stays missing in both (the last output shows `NaN` for order 12) |

### DISTINCT and CASE

```python
"""p_distinct_case.py: DISTINCT, COUNT(DISTINCT) and CASE WHEN, as SQL and as pandas."""
import numpy as np

from shop import *

con = connect()
customers, orders = frames(con)

a = sql(con, "SELECT DISTINCT status FROM orders ORDER BY status")
b = orders[["status"]].drop_duplicates().sort_values("status")
same(a, b)

a = sql(con, "SELECT COUNT(DISTINCT customer_id) AS n FROM orders")
n = orders["customer_id"].nunique()            # nunique skips missing values by default, like COUNT(DISTINCT)
same(a, pd.DataFrame({"n": [n]}))
print("distinct customers with an order:", n, "| distinct rows of (customer_id, status):", len(orders[["customer_id", "status"]].drop_duplicates()))

# CASE WHEN ... THEN ... ELSE ... END
a = sql(con, """
    SELECT order_id,
           CASE WHEN amount >= 100 THEN 'large'
                WHEN amount >= 50  THEN 'medium'
                ELSE 'small' END AS size
    FROM orders ORDER BY order_id""")
conditions = [orders["amount"] >= 100, orders["amount"] >= 50]
b = orders.assign(size=np.select(conditions, ["large", "medium"], default="small"))[["order_id", "size"]]
same(a, b)
print(a.assign(amount=orders["amount"]).loc[[0, 1, 2, 3, 5, 9]])
```

```text
same: 3 rows x 1 columns
same: 1 rows x 1 columns
distinct customers with an order: 6 | distinct rows of (customer_id, status): 10
same: 12 rows x 2 columns
   order_id    size  amount
0        10   large   120.0
1        11  medium    80.0
2        12   small     NaN
3        13   small    45.0
5        15   large   300.0
9        19   small     NaN
```

`DISTINCT` is `drop_duplicates()`, and `COUNT(DISTINCT x)` is `nunique()`. The two differ on a missing value, as the output shows: of 12 orders, `nunique()` finds 6 customers (the missing id is not counted), while `drop_duplicates` on (customer, status) keeps 10 rows, one of which has a missing customer id. `CASE WHEN` becomes `np.select(conditions, choices, default=...)`; the conditions are tried in order, as in SQL.

Look at orders 12 and 19 in the last output: their amount is missing, and both tools label them `small`. In SQL the comparison `NULL >= 100` is not true, so the `ELSE` branch catches the row; in pandas `NaN >= 100` is `False`, so `default` catches it. They agree, and both are probably wrong for your purpose: a missing amount is not a small amount. If it matters, give missing its own `WHEN amount IS NULL` branch (in pandas, a first condition `orders["amount"].isna()`).

---

## 7. Joins (Hands-on)

```python
"""p_joins.py: the four join types, as SQL and as pandas, with the rows counted."""
from shop import *

con = connect()
customers, orders = frames(con)

pairs = [
    ("INNER", "inner", "SELECT o.order_id, COALESCE(o.customer_id, c.customer_id) AS customer_id, c.name FROM orders o INNER JOIN customers c ON o.customer_id = c.customer_id"),
    ("LEFT", "left", "SELECT o.order_id, COALESCE(o.customer_id, c.customer_id) AS customer_id, c.name FROM orders o LEFT JOIN customers c ON o.customer_id = c.customer_id"),
    ("RIGHT", "right", "SELECT o.order_id, COALESCE(o.customer_id, c.customer_id) AS customer_id, c.name FROM orders o RIGHT JOIN customers c ON o.customer_id = c.customer_id"),
    ("FULL", "outer", "SELECT o.order_id, COALESCE(o.customer_id, c.customer_id) AS customer_id, c.name FROM orders o FULL OUTER JOIN customers c ON o.customer_id = c.customer_id"),
]
for sql_name, how, query in pairs:
    a = sql(con, query)
    merged = orders.merge(customers, how=how, on="customer_id")
    b = merged[["order_id", "customer_id", "name"]]
    print(f"{sql_name:5s} join: {len(a):2d} rows in SQL, {len(b):2d} rows in pandas ", end="")
    same(a, b, by=["order_id", "customer_id"])

# SQL has two key columns (o.customer_id and c.customer_id) and a row with no partner has NULL in one of them;
# merge(on=...) keeps ONE key column, filled from whichever side has it, which is what COALESCE does above.
# which side did a row come from? SQL tests the column for NULL; pandas can label the rows
merged = orders.merge(customers, how="outer", on="customer_id", indicator=True)
print(merged["_merge"].value_counts().to_string())
print(merged.loc[merged["_merge"] != "both", ["order_id", "customer_id", "name", "_merge"]].to_string())

# SQL's anti-join (accounts without orders) and its pandas form
a = sql(con, "SELECT c.name FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id WHERE o.order_id IS NULL")
b = customers[~customers["customer_id"].isin(orders["customer_id"])][["name"]]
same(a, b)
print(a)
```

```text
INNER join: 10 rows in SQL, 10 rows in pandas same: 10 rows x 3 columns
LEFT  join: 12 rows in SQL, 12 rows in pandas same: 12 rows x 3 columns
RIGHT join: 11 rows in SQL, 11 rows in pandas same: 11 rows x 3 columns
FULL  join: 13 rows in SQL, 13 rows in pandas same: 13 rows x 3 columns
_merge
both          10
left_only      2
right_only     1
    order_id  customer_id name      _merge
10       NaN          6.0  Fay  right_only
11      20.0          7.0  NaN   left_only
12      21.0          NaN  NaN   left_only
same: 1 rows x 1 columns
  name
0  Fay
```

![Grouped bars for inner, left, right and full outer joins of the 12 orders with the 6 customers. SQLite and pandas give the same counts: 10, 12, 11 and 13.](images/join-row-counts.svg)

*Rows after each join type, SQLite against pandas (figure script `m00_05_sql_to_pandas.py`).*

| SQL | pandas | Rows here |
|---|---|---:|
| `JOIN` or `INNER JOIN` | `merge(..., how="inner")` (the default) | 10 |
| `LEFT JOIN` | `how="left"` | 12 |
| `RIGHT JOIN` | `how="right"` | 11 |
| `FULL OUTER JOIN` | `how="outer"` | 13 |
| `WHERE o.id IS NULL` after a left join (an anti-join) | `~df["k"].isin(other["k"])` | 1 (Fay) |

Three details the output shows.

- **One key column, not two.** SQL keeps `o.customer_id` and `c.customer_id`, and a row with no partner has `NULL` in one of them. `merge(on="customer_id")` keeps a single key column, filled from whichever side has it. The SQL in the program uses `COALESCE(o.customer_id, c.customer_id)` to ask for the same thing, and without it the assertion fails (that was the first run of this program).
- **Where did the row come from?** `indicator=True` adds a `_merge` column with `both`, `left_only` or `right_only`: 10, 2 and 1 here, the two orders without a customer and Fay without orders. It replaces the `IS NULL` test on the other side's key.
- **The anti-join** (customers with no orders) is a left join plus `IS NULL` in SQL and `~isin` in pandas. Section 9 shows why not to write it with `NOT IN` in SQL.

---

## 8. Window Functions (Hands-on)

A window function computes a value for every row from the group it belongs to, without collapsing the rows. SQLite's documentation defines `row_number` as the number of the row within its partition, `rank` as the row number of the first peer in each group (so ties share a rank and leave a gap), and `lag` as the expression evaluated on the previous row of the partition, or `NULL` if there is none. In pandas each one is a method on a grouped column.

```python
"""p_windows.py: window functions (ROW_NUMBER, a running total, LAG, RANK, a share of the group total), as SQL and as pandas."""
from shop import *

con = connect()
customers, orders = frames(con)

a = sql(con, """
    SELECT order_id, customer_id, amount,
           ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY ordered_on) AS nth_order,
           SUM(amount)  OVER (PARTITION BY customer_id ORDER BY ordered_on) AS running,
           LAG(amount)  OVER (PARTITION BY customer_id ORDER BY ordered_on) AS previous,
           SUM(amount)  OVER (PARTITION BY customer_id)                       AS customer_total
    FROM orders
    WHERE customer_id IN (1, 2, 3)
    ORDER BY customer_id, ordered_on""")
print(a)

o = orders[orders["customer_id"].isin([1, 2, 3])].sort_values(["customer_id", "ordered_on"])
g = o.groupby("customer_id")["amount"]
b = o.assign(
    nth_order=o.groupby("customer_id").cumcount() + 1,   # ROW_NUMBER
    running=g.cumsum(),                                  # SUM(...) OVER (... ORDER BY ...)
    previous=g.shift(1),                                 # LAG
    customer_total=g.transform("sum"),                   # SUM(...) OVER (PARTITION BY ...)
)[["order_id", "customer_id", "amount", "nth_order", "running", "previous", "customer_total"]]
try:
    same(a, b)
except AssertionError as error:
    print("not the same:", str(error).splitlines()[0], "| first difference:", str(error).splitlines()[-1])

# SQL's running SUM skips the NULL and carries 200 forward; pandas' cumsum leaves NaN on that row. Say what you mean:
b = b.assign(running=o.assign(filled=o["amount"].fillna(0)).groupby("customer_id")["filled"].cumsum())
same(a, b)

# RANK: ties share a rank and leave a gap. pandas rank(method="min") does the same
a = sql(con, "SELECT order_id, amount, RANK() OVER (ORDER BY amount DESC) AS r FROM orders WHERE amount IS NOT NULL ORDER BY r, order_id")
v = orders.dropna(subset=["amount"])
b = v.assign(r=v["amount"].rank(method="min", ascending=False).astype(int)).sort_values(["r", "order_id"])[["order_id", "amount", "r"]]
same(a, b)
print(a.head(6).to_string(index=False))
```

```text
   order_id  customer_id  amount  nth_order  running  previous  customer_total
0        10            1   120.0          1    120.0       NaN           200.0
1        11            1    80.0          2    200.0     120.0           200.0
2        12            1     NaN          3    200.0      80.0           200.0
3        13            2    45.0          1     45.0       NaN            90.0
4        14            2    45.0          2     90.0      45.0            90.0
5        15            3   300.0          1    300.0       NaN           360.0
6        16            3    60.0          2    360.0     300.0           360.0
not the same: DataFrame.iloc[:, 4] (column name="running") are different | first difference: At positional index 2, first diff: 200.0 != nan
same: 7 rows x 7 columns
same: 10 rows x 3 columns
 order_id  amount  r
       15   300.0  1
       10   120.0  2
       18    90.0  3
       11    80.0  4
       20    70.0  5
       16    60.0  6
```

| SQL | pandas |
|---|---|
| `ROW_NUMBER() OVER (PARTITION BY k ORDER BY t)` | `sort_values(["k", "t"])`, then `groupby("k").cumcount() + 1` |
| `SUM(x) OVER (PARTITION BY k ORDER BY t)` | `groupby("k")["x"].cumsum()` (see the difference below) |
| `LAG(x) OVER (PARTITION BY k ORDER BY t)` | `groupby("k")["x"].shift(1)` |
| `SUM(x) OVER (PARTITION BY k)` | `groupby("k")["x"].transform("sum")` |
| `RANK() OVER (ORDER BY x DESC)` | `rank(method="min", ascending=False)` |

The assertion caught a real difference in this run. Customer 1's third order has a missing amount. SQL's running `SUM` skips it and carries the total on: 120, 200, 200. pandas' `cumsum` puts `NaN` on that row. The message says `200.0 != nan` at position 2. The fix says what you mean, here that a missing amount adds nothing (`fillna(0)` before the `cumsum`), and the second `same` passes. If the first order of a customer had a missing amount, SQL would show `NULL` and the `fillna(0)` version would show 0; decide which you want.

The last pair uses `rank(method="min")`, which gives ties the same rank and leaves a gap, as `RANK` does. The default `method="average"` would give the two 45.0 orders the rank 7.5 each, where SQL's `RANK` and `method="min"` give both of them 7.

---

## 9. NULL and NaN: Where the Two Disagree (Hands-on)

SQL has one marker for "unknown", `NULL`, and a three-valued logic in which a comparison with `NULL` is neither true nor false. pandas has `NaN` for missing numbers (and `NaN` or `None` in text columns), with the ordinary two-valued logic of Python and NumPy, except that `NaN` compares unequal to everything, itself included. The pandas page on SQL comparisons says that `NULL` checking is done with `isna()` and `notna()`. The program lines up the operations side by side.

```python
"""p_nulls_a.py: NULL in SQL against NaN in pandas, row by row: comparisons, counts, sums, NOT IN."""
import numpy as np

from shop import *

con = connect()
customers, orders = frames(con)

def one(text):
    return con.execute(text).fetchone()[0]

print("1. equality with a missing value")
print("   SQL    amount = NULL           ->", one("SELECT COUNT(*) FROM orders WHERE amount = NULL"), "rows")
print("   SQL    amount IS NULL          ->", one("SELECT COUNT(*) FROM orders WHERE amount IS NULL"), "rows")
print("   pandas amount == np.nan        ->", int((orders["amount"] == np.nan).sum()), "rows")
print("   pandas amount.isna()           ->", int(orders["amount"].isna().sum()), "rows")
print("   SQL    NULL = NULL             ->", one("SELECT NULL = NULL"), "| Python  nan == nan ->", np.nan == np.nan, "| pandas pd.NA == pd.NA ->", pd.NA == pd.NA)

print("2. not equal to a value (customers whose region is not 'north')")
print("   SQL    region != 'north'       ->", [r[0] for r in con.execute("SELECT name FROM customers WHERE region != 'north' ORDER BY name")])
print("   pandas region != 'north'       ->", customers.loc[customers["region"] != "north", "name"].tolist())
print("   pandas, SQL's meaning          ->", customers.loc[customers["region"].notna() & (customers["region"] != "north"), "name"].tolist())

print("3. counting the 12 orders")
print("   SQL    COUNT(*), COUNT(amount) ->", con.execute("SELECT COUNT(*), COUNT(amount) FROM orders").fetchone())
print("   pandas len, size, count()      ->", len(orders), orders["amount"].size, orders["amount"].count())

print("4. the sum of nothing (refunded orders have no amount)")
print("   SQL    SUM(amount) refunded    ->", one("SELECT SUM(amount) FROM orders WHERE status = 'refunded'"))
print("   pandas sum()                   ->", orders.loc[orders["status"] == "refunded", "amount"].sum())
print("   pandas sum(min_count=1)        ->", orders.loc[orders["status"] == "refunded", "amount"].sum(min_count=1))
print("   SQL    AVG(amount)             ->", one("SELECT AVG(amount) FROM orders"), "| pandas mean() ->", orders["amount"].mean())

print("5. NOT IN with a NULL in the list (customers with no order)")
print("   SQL    NOT IN (subquery)       ->", [r[0] for r in con.execute("SELECT name FROM customers WHERE customer_id NOT IN (SELECT customer_id FROM orders)")])
print("   SQL    NOT EXISTS              ->", [r[0] for r in con.execute("SELECT name FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)")])
print("   pandas ~isin                   ->", customers.loc[~customers["customer_id"].isin(orders["customer_id"]), "name"].tolist())

print("6. the type of a column that has a NULL")
print("   SQL    customer_id typeof      ->", sorted({r[0] for r in con.execute("SELECT typeof(customer_id) FROM orders")}))
print("   pandas customer_id dtype       ->", orders["customer_id"].dtype, "| with dtype_backend='numpy_nullable':",
      pd.read_sql_query("SELECT customer_id FROM orders", con, dtype_backend="numpy_nullable")["customer_id"].dtype)
```

```text
1. equality with a missing value
   SQL    amount = NULL           -> 0 rows
   SQL    amount IS NULL          -> 2 rows
   pandas amount == np.nan        -> 0 rows
   pandas amount.isna()           -> 2 rows
   SQL    NULL = NULL             -> None | Python  nan == nan -> False | pandas pd.NA == pd.NA -> <NA>
2. not equal to a value (customers whose region is not 'north')
   SQL    region != 'north'       -> ['Chen', 'Dara', 'Fay']
   pandas region != 'north'       -> ['Chen', 'Dara', 'Eli', 'Fay']
   pandas, SQL's meaning          -> ['Chen', 'Dara', 'Fay']
3. counting the 12 orders
   SQL    COUNT(*), COUNT(amount) -> (12, 10)
   pandas len, size, count()      -> 12 12 10
4. the sum of nothing (refunded orders have no amount)
   SQL    SUM(amount) refunded    -> None
   pandas sum()                   -> 0.0
   pandas sum(min_count=1)        -> nan
   SQL    AVG(amount)             -> 85.0 | pandas mean() -> 85.0
5. NOT IN with a NULL in the list (customers with no order)
   SQL    NOT IN (subquery)       -> []
   SQL    NOT EXISTS              -> ['Fay']
   pandas ~isin                   -> ['Fay']
6. the type of a column that has a NULL
   SQL    customer_id typeof      -> ['integer', 'null']
   pandas customer_id dtype       -> float64 | with dtype_backend='numpy_nullable': Int64
```

Read it item by item.

1. **Equality with a missing value never matches**, in either tool: `amount = NULL` and `amount == np.nan` both select 0 rows. Use `IS NULL` and `isna()`. `NULL = NULL` is itself `NULL` in SQL, `nan == nan` is `False` in Python, and `pd.NA == pd.NA` is `<NA>`.
2. **`!=` differs.** `region != 'north'` leaves out the customer whose region is missing in SQL (3 rows), and keeps it in pandas (4 rows), because `NaN != 'north'` is `True`. To get SQL's meaning, test `notna()` as well.
3. **The counts agree** once you pick the right one: `COUNT(*)` is `len()` or `size` (12), and `COUNT(amount)` is `count()` (10). `count()` counts non-missing values, which is why the pandas page on SQL comparisons warns that after a `groupby` it returns one number per column.
4. **A sum of nothing differs.** SQL's `SUM` of no values is `NULL`; pandas' `sum()` is `0.0`. `sum(min_count=1)` returns `NaN`, which is SQL's answer. `AVG` and `mean()` agree: both skip the missing values (85.0, from 850 over 10 amounts). Replacing the missing amounts with 0 first would give 850 over 12, which is 70.83 (practice question 5).
5. **`NOT IN` with a `NULL` in the list returns nothing.** `customer_id NOT IN (SELECT customer_id FROM orders)` returns 0 rows because the subquery contains a `NULL`: for any customer, "is not equal to the unknown" is itself unknown, so no row passes. `NOT EXISTS` and pandas' `~isin` both return Fay. This is the most dangerous item in the list: the query runs, returns no error and is empty.
6. **A column with a missing value changes type.** SQLite stores `integer` and `null`; pandas reads `float64`. `dtype_backend="numpy_nullable"` gives `Int64`, which holds integers and a real missing value.

The second program takes the three places where a missing value is a *key*.

```python
"""p_nulls_b.py: NULL as a group key, as a sort position and as a join key."""
from shop import *

con = connect()
customers, orders = frames(con)

print("1. GROUP BY region (customers)")
a = sql(con, "SELECT region, COUNT(*) AS n FROM customers GROUP BY region ORDER BY region")
print(a.to_string(index=False))
b = customers.groupby("region").size().rename("n").reset_index()
print("pandas groupby(), default: ", len(b), "groups, accounts counted:", int(b["n"].sum()), "of", len(customers))
c = customers.groupby("region", dropna=False).size().rename("n").reset_index()
print("pandas dropna=False:       ", len(c), "groups, accounts counted:", int(c["n"].sum()))
same(a, c.sort_values("region", na_position="first"))

print("2. ORDER BY region ascending: where do the missing values go?")
print("   SQLite :", [r[0] for r in con.execute("SELECT name FROM customers ORDER BY region, name")])
print("   pandas :", customers.sort_values(["region", "name"])["name"].tolist())
print("   pandas, na_position='first':", customers.sort_values(["region", "name"], na_position="first")["name"].tolist())

print("3. joining on a key that is missing on both sides")
con.execute("CREATE TABLE left_t (k INTEGER, tag TEXT)")
con.execute("CREATE TABLE right_t (k INTEGER, note TEXT)")
con.executemany("INSERT INTO left_t VALUES (?, ?)", [(1, "a"), (None, "b")])
con.executemany("INSERT INTO right_t VALUES (?, ?)", [(None, "x"), (1, "y")])
l, r = sql(con, "SELECT * FROM left_t"), sql(con, "SELECT * FROM right_t")
a = sql(con, "SELECT l.k, tag, note FROM left_t l INNER JOIN right_t r ON l.k = r.k")
b = l.merge(r, on="k")
print("   SQL inner join rows   :", len(a))
print("   pandas merge rows     :", len(b))
print(b.to_string(index=False))
print("   pandas, SQL's meaning :", len(l.dropna(subset=["k"]).merge(r.dropna(subset=["k"]), on="k")))

print("4. DISTINCT and drop_duplicates treat missing values as equal")
print("   SQL    DISTINCT region        :", len(con.execute("SELECT DISTINCT region FROM customers").fetchall()), "rows")
print("   pandas drop_duplicates        :", len(customers[["region"]].drop_duplicates()), "rows")
print("   SQL    COUNT(DISTINCT region) :", con.execute("SELECT COUNT(DISTINCT region) FROM customers").fetchone()[0],
      "| pandas nunique():", customers["region"].nunique(), "| nunique(dropna=False):", customers["region"].nunique(dropna=False))
```

```text
1. GROUP BY region (customers)
region  n
   NaN  1
 north  2
 south  2
  west  1
pandas groupby(), default:  3 groups, accounts counted: 5 of 6
pandas dropna=False:        4 groups, accounts counted: 6
same: 4 rows x 2 columns
2. ORDER BY region ascending: where do the missing values go?
   SQLite : ['Eli', 'Asha', 'Ben', 'Chen', 'Dara', 'Fay']
   pandas : ['Asha', 'Ben', 'Chen', 'Dara', 'Fay', 'Eli']
   pandas, na_position='first': ['Eli', 'Asha', 'Ben', 'Chen', 'Dara', 'Fay']
3. joining on a key that is missing on both sides
   SQL inner join rows   : 1
   pandas merge rows     : 2
  k tag note
1.0   a    y
NaN   b    x
   pandas, SQL's meaning : 1
4. DISTINCT and drop_duplicates treat missing values as equal
   SQL    DISTINCT region        : 4 rows
   pandas drop_duplicates        : 4 rows
   SQL    COUNT(DISTINCT region) : 3 | pandas nunique(): 3 | nunique(dropna=False): 4
```

1. **A missing group key.** SQL makes a group for it. `groupby("region")` drops those rows and counts 5 of 6 accounts. `groupby("region", dropna=False)` keeps them as a group. The pandas documentation describes `dropna` as dropping the rows with missing group keys when true and treating them as a key when false. After `dropna=False` the assertion passes.
2. **Sorting.** In SQLite, ascending order puts the missing value first; `sort_values` puts it last; `na_position="first"` reproduces SQLite. Check the database you use rather than assuming.
3. **Joining on a missing key.** SQL never matches a `NULL` with a `NULL`: 1 row. `merge` matches them: 2 rows, one of which pairs `b` with `x` through the missing key. The pandas documentation of `merge` says it directly: if both key columns contain rows where the key is null, those rows are matched against each other, and this is different from usual SQL join behaviour. Drop the missing keys first to get SQL's result.
4. **`DISTINCT` and `drop_duplicates`** treat missing values as equal (4 rows each), as SQLite's documentation of `NULL` handling says for `SELECT DISTINCT`.

![A table of eleven checks run in SQLite and in pandas. The equality, the two counts and the mean agree. The sum of only missing values, not-equal, NOT IN, grouping on a missing key, the first row of a sort, a join on missing keys and a running sum differ.](images/null-vs-nan.svg)

*Eleven small checks, each run in both tools (figure script `m00_05_sql_to_pandas.py`).*

---

## 10. Merges That Change the Row Count (Hands-on)

The most common silent error in a pandas pipeline is a merge that returns more rows than the table it was meant to decorate. Section 5 gave the formula; here it is checked on a real duplicate. The `customers` table gets a second row for customers 1 and 3 (say, an address history loaded without a "current" flag).

```python
"""p_merge_counts.py: a join on a key that is not unique multiplies rows, and the totals with them."""
from shop import *

con = connect()
customers, orders = frames(con)

# the customers table gets a second row for customers 1 and 3 (say, an address history that was loaded without a "current" flag)
extra = customers[customers["customer_id"].isin([1, 3])].assign(region="old")
dup = pd.concat([customers, extra], ignore_index=True)
con.execute("CREATE TABLE customers_dup AS SELECT * FROM customers UNION ALL SELECT customer_id, name, 'old', plan FROM customers WHERE customer_id IN (1, 3)")

per_key_left = orders["customer_id"].value_counts()
per_key_right = dup["customer_id"].value_counts()
print("rows per key in orders   :", per_key_left.sort_index().to_dict())
print("rows per key in customers:", per_key_right.sort_index().to_dict())
by_hand = int(sum(per_key_left[k] * per_key_right[k] for k in per_key_left.index if k in per_key_right.index))
print("by the formula, sum over keys of (rows left x rows right) =", by_hand)

before = len(orders)
merged = orders.merge(dup, on="customer_id")
print("pandas inner merge:", len(merged), "rows (orders had", before, ")")
print("SQL inner join    :", con.execute("SELECT COUNT(*) FROM orders o JOIN customers_dup c ON o.customer_id = c.customer_id").fetchone()[0], "rows")
print("revenue: all orders", orders["amount"].sum(), "| inner join with the unique customers", orders.merge(customers, on="customer_id")["amount"].sum(),
      "| inner join with the duplicated customers", merged["amount"].sum())

try:
    orders.merge(dup, on="customer_id", validate="many_to_one")
except Exception as error:
    print(type(error).__name__ + ":", str(error).splitlines()[0])
ok = orders.merge(customers, on="customer_id", validate="many_to_one", how="left")
print("with a unique right side, validate passes:", len(ok), "rows")
print("duplicated keys on the right:", dup.loc[dup["customer_id"].duplicated(keep=False), "customer_id"].unique().tolist())
```

```text
rows per key in orders   : {1.0: 3, 2.0: 2, 3.0: 2, 4.0: 1, 5.0: 2, 7.0: 1}
rows per key in customers: {1: 2, 2: 1, 3: 2, 4: 1, 5: 1, 6: 1}
by the formula, sum over keys of (rows left x rows right) = 15
pandas inner merge: 15 rows (orders had 12 )
SQL inner join    : 15 rows
revenue: all orders 850.0 | inner join with the unique customers 765.0 | inner join with the duplicated customers 1325.0
MergeError: Merge keys are not unique in right dataset; not a many-to-one merge
with a unique right side, validate passes: 12 rows
duplicated keys on the right: [1, 3]
```

The formula, summed over the keys, gives 15; pandas and SQLite both return 15 rows from 12 orders. Revenue shows the cost: the orders that matched a customer add up to 765 with the unique customers table and to 1,325 with the duplicated one, because every order of customers 1 and 3 was counted twice. No error was raised. `validate="many_to_one"` says "the right side must have unique keys", and raises a `MergeError` when it does not. The other values are `one_to_one`, `one_to_many` and `many_to_many` (which checks nothing).

![Rows after an inner merge of orders with customers as customers 1 and 3 are stored one to six times. The measured rows, 10, 15, 20, 25, 30 and 35, lie on the points of the formula.](images/merge-row-growth.svg)

*The rows of a merge grow with the duplicates, exactly as the sum over keys says (figure script `m00_05_sql_to_pandas.py`).*

Three habits catch this: write down the row count you expect before the merge (section 5); pass `validate=` on every merge whose key is supposed to be unique; and compare `len` before and after. Left joins have a similar formula, practised in the advanced questions.

---

## 11. Index or Column? (Hands-on)

In SQL a key is a column. In pandas a key can also be the *index*, a separate structure that pandas uses to line rows up. Operations that return a grouped result put the key in the index, and operations that combine two objects align them by index label. Both are useful, and both give wrong numbers without an error when you forget which one you have.

```python
"""p_index_column.py: the index is a place where pandas keeps a key; SQL has no such thing."""
from shop import *

con = connect()
customers, orders = frames(con)

a = sql(con, "SELECT customer_id, SUM(amount) AS total FROM orders WHERE customer_id IS NOT NULL GROUP BY customer_id ORDER BY customer_id")
totals = orders.groupby("customer_id")["amount"].sum()
print(type(totals).__name__, "with index name", totals.index.name)
try:
    same(a, totals.to_frame("total"))
except AssertionError as error:
    print("not the same:", " / ".join(line for line in str(error).splitlines() if line)[:150])
same(a, totals.rename("total").reset_index())
same(a, orders.groupby("customer_id", as_index=False)["amount"].sum().rename(columns={"amount": "total"}))

print("--- share of the customer's total, SQL: amount / SUM(amount) OVER (PARTITION BY customer_id)")
a = sql(con, "SELECT order_id, ROUND(amount / SUM(amount) OVER (PARTITION BY customer_id), 3) AS share FROM orders WHERE customer_id = 1 OR customer_id = 2 OR customer_id = 3 ORDER BY order_id")
wrong = orders["amount"] / orders.groupby("customer_id")["amount"].sum()
print("dividing by the groupby result aligns on index labels (row 0, 1, 2, ... against customer ids):")
print(wrong.round(3).head(8).to_string())
right = orders["amount"] / orders.groupby("customer_id")["amount"].transform("sum")
sub = orders.assign(share=right.round(3)).loc[orders["customer_id"].isin([1, 2, 3]), ["order_id", "share"]]
same(a, sub)

print("--- after a filter the labels keep their old values")
paid = orders[orders["status"] == "paid"]
print("labels of the first 3 paid rows:", paid.index[:3].tolist(), "| paid.loc[2] ->", end=" ")
try:
    paid.loc[2]
except KeyError as error:
    print("KeyError", error)
print("paid.iloc[2] -> order", paid.iloc[2]["order_id"], "| after reset_index, loc[2] -> order", paid.reset_index(drop=True).loc[2, "order_id"])

print("--- merge on a key that is an index")
by_id = customers.set_index("customer_id")
m1 = orders.merge(by_id, left_on="customer_id", right_index=True, how="left")
m2 = orders.join(by_id, on="customer_id")
print("merge(right_index=True) keeps labels", m1.index[:3].tolist(), "| join(on=) keeps", m2.index[:3].tolist(), "| same rows:", len(m1) == len(m2))
```

```text
Series with index name customer_id
not the same: DataFrame are different / DataFrame shape mismatch / [left]:  (6, 2) / [right]: (6, 1)
same: 6 rows x 2 columns
same: 6 rows x 2 columns
--- share of the customer's total, SQL: amount / SUM(amount) OVER (PARTITION BY customer_id)
dividing by the groupby result aligns on index labels (row 0, 1, 2, ... against customer ids):
0      NaN
1    0.400
2      NaN
3    0.125
4    1.800
5    3.333
6      NaN
7    0.357
same: 7 rows x 2 columns
--- after a filter the labels keep their old values
labels of the first 3 paid rows: [0, 1, 3] | paid.loc[2] -> KeyError 2
paid.iloc[2] -> order 13 | after reset_index, loc[2] -> order 13
--- merge on a key that is an index
merge(right_index=True) keeps labels [0, 1, 2] | join(on=) keeps [0, 1, 2] | same rows: True
```

- **A grouped result has its key in the index.** The first assertion fails, with a shape mismatch (6, 2) against (6, 1), because SQL's result has `customer_id` as a column and the pandas Series has it as the index. `reset_index()` or `groupby(..., as_index=False)` (the pandas documentation calls the latter effectively "SQL-style" grouped output) puts it back as a column, and the assertions pass.
- **Dividing by a grouped result aligns on labels.** The share of each order in its customer's total is `amount / SUM(amount) OVER (PARTITION BY customer_id)`. Writing `orders["amount"] / orders.groupby("customer_id")["amount"].sum()` divides row 0, 1, 2, ... by the group total whose *customer id* equals that row label. Row 0 and row 6 find no customer with that id, and row 2 has a missing amount, so those three are `NaN`; the rest get a number that looks plausible, and row 4 shows 1.8, a share above 100%. `transform("sum")` returns one value per original row and is the translation of the window function; with it the assertion passes.
- **A filter keeps the old labels.** After keeping the paid orders, the first three row labels are 0, 1 and 3, `loc[2]` raises a `KeyError` (label 2 was filtered out), and `iloc[2]` takes the third row by position. When you mean "the third row", say `iloc`; when you mean "the row labelled 2", say `loc`.
- **Merging on an index.** `merge(left_on=..., right_index=True)` and `join(on=...)` both use the right table's index as the key and give the same rows here.

A simple rule keeps most of this under control: keep keys as ordinary columns (`reset_index()` after a groupby, `as_index=False`, or `set_index` only for a moment) and use `transform` when you want a value per original row.

---

## 12. Where Should the Work Run? (Hands-on)

A query can be answered in the database, and its rows then moved to Python, or all rows can be moved and answered in pandas. The result is the same; the cost is not. The program builds a table of 300,000 events in SQLite and answers one question both ways.

```python
"""p_where_to_work.py: the same aggregate computed inside the database and in pandas after pulling every row (300,000 rows)."""
import random
import sqlite3
import time

import pandas as pd

from shop import same

random.seed(11)
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE events (user_id INTEGER, kind TEXT, amount REAL)")
kinds = ["view", "click", "buy", "refund"]
con.executemany("INSERT INTO events VALUES (?, ?, ?)",
                [(random.randrange(5000), random.choice(kinds), round(random.random() * 100, 2)) for _ in range(300_000)])
query = "SELECT kind, COUNT(*) AS n, ROUND(SUM(amount), 2) AS total FROM events GROUP BY kind"

t = time.perf_counter()
a = pd.read_sql_query(query, con)
t_sql = time.perf_counter() - t

t = time.perf_counter()
everything = pd.read_sql_query("SELECT * FROM events", con)
b = (everything.groupby("kind").agg(n=("amount", "size"), total=("amount", "sum")).reset_index()
     .assign(total=lambda x: x["total"].round(2)))
t_pandas = time.perf_counter() - t

same(a, b, by="kind")
print("rows that crossed from the database to Python: SQL aggregate", len(a), "| pull everything", len(everything))
print(f"time (this machine, one run): SQL aggregate {t_sql * 1000:.0f} ms | pull everything and groupby {t_pandas * 1000:.0f} ms")
print("memory of the pulled frame:", round(everything.memory_usage(deep=True).sum() / 1e6, 1), "MB")
```

```text
same: 4 rows x 3 columns
rows that crossed from the database to Python: SQL aggregate 4 | pull everything 300000
time (this machine, one run): SQL aggregate 248 ms | pull everything and groupby 602 ms
memory of the pulled frame: 20.9 MB
```

The aggregate in SQL moved 4 rows to Python; pulling everything moved 300,000 rows, which took 20.9 MB of memory as a DataFrame. The timings are one run on one machine and will differ on yours (248 ms against 602 ms here); the row counts and the memory do not depend on the machine. At the same row width, 40 million rows would be about 2.8 GB ($20.9 \times 40{,}000{,}000 / 300{,}000 \approx 2{,}787$ MB), which is where the pull-everything approach stops working.

A workable rule: filter and aggregate in the database until the result fits comfortably in memory, then use pandas for what SQL does badly (feature building, reshaping, plotting, anything iterative). Everything in this lesson is how you check that the two halves agree.

---

## 13. Common Mistakes and How to Fix Them (Hands-on)

**1. Reading `groupby` as `GROUP BY`.** It drops the rows whose key is missing: 5 of 6 accounts counted. Fix: `dropna=False`, or write the count of the table next to the count of the groups.

**2. `df[df["x"] != "a"]` meaning "x is not a".** It keeps the missing rows: 4 rows where SQL gives 3. Fix: add `notna()` when you want SQL's meaning, and decide deliberately whether the missing rows should be in.

**3. `sum()` of an all-missing group as 0.** SQL says `NULL`. Fix: `sum(min_count=1)`, so an unknown total stays unknown.

**4. A merge that multiplies rows.** 12 orders became 15, and revenue 765 became 1,325. Fix: `validate="many_to_one"`, and compare the row count before and after.

**5. `NOT IN` with a subquery that can return `NULL`.** 0 rows instead of 1. Fix: `NOT EXISTS`, or filter the `NULL`s out of the subquery.

**6. Dividing by a grouped Series.** It aligns on labels and returns plausible wrong numbers. Fix: `transform`.

**7. Writing `HAVING` as a row filter before the groupby.** The condition is about the group. Fix: filter the grouped frame.

**8. A missing key joined to a missing key.** pandas matches them, SQL does not. Fix: drop the missing keys before the merge.

**9. Filtering the rows in pandas that the database could have dropped.** 300,000 rows moved instead of 4. Fix: aggregate in SQL first.

---

## Practice (Hands-on, then Advanced)

Nine exercises, then interview questions. The advanced practice at the end needs section 14. Try each exercise before you open its answer.

**Conceptual**

<details><summary><strong>1. Why does `HAVING` become a boolean filter on the grouped frame, and what goes wrong if you apply the condition before the `groupby`?</strong></summary>

`HAVING` tests a property of the group, such as its row count or its total, and that property exists only after the groups are built. Applied before, the same condition tests the rows: in the example of the debugging exercise below, "total over 150" became "amount over 150", which kept one row, and the customer whose three orders add up to 200 was lost. `WHERE` filters rows before grouping, `HAVING` filters groups after (section 4 measured both).

</details>

<details><summary><strong>2. `amount == np.nan` returns no rows. What replaces it, and why does the SQL `amount = NULL` return no rows either?</strong></summary>

`isna()` (SQL: `IS NULL`). In pandas `NaN` is unequal to everything, itself included, so the equality never holds. In SQL a comparison with `NULL` is `NULL` (unknown), and `WHERE` keeps only the rows where the condition is true, so no row passes. Two different mechanisms, the same remedy: ask whether the value is missing, never whether it equals something.

</details>

<details><summary><strong>3. Two tables each have a row whose key is missing. What does an inner join return in SQL, and what does `merge` return, and which would you choose for a report?</strong></summary>

SQL joins on equality, and `NULL = NULL` is not true, so those rows never pair: 1 row in the program of section 9. `merge` pairs them: 2 rows. For a report, SQL's answer is almost always the one meant, since two rows with an unknown key do not describe the same entity. Drop the missing keys before the merge, or use `validate=` and a row count to see what happened.

</details>

**Numerical**

<details><summary><strong>4. Left key counts are a: 2, b: 1, c: 1 and right key counts are a: 3, c: 2, d: 1. How many rows does each of the four joins return?</strong></summary>

Inner: $2 \cdot 3 + 1 \cdot 2 = 8$ (b has no partner and d has no partner). Left: 8 plus the left rows without a partner (b: 1) is 9. Right: 8 plus d: 1 is 9. Full outer: 8 + 1 + 1 = 10. The program counts the same.

```python
"""practice_join_counts.py: how many rows does each join give? Standard library only. Left key counts {a: 2, b: 1, c: 1}, right key counts {a: 3, c: 2, d: 1}."""
left = {"a": 2, "b": 1, "c": 1}
right = {"a": 3, "c": 2, "d": 1}

inner = sum(n * right[k] for k, n in left.items() if k in right)
only_left = sum(n for k, n in left.items() if k not in right)
only_right = sum(n for k, n in right.items() if k not in left)
print("inner:", inner)
print("left:", inner + only_left)
print("right:", inner + only_right)
print("full outer:", inner + only_left + only_right)
```

```text
inner: 8
left: 9
right: 9
full outer: 10
```

</details>

<details><summary><strong>5. Of the 12 orders, 2 have no amount. What are `COUNT(*)`, `COUNT(amount)`, `SUM`, `AVG`, and the average if the missing amounts are replaced by 0 first?</strong></summary>

12, 10, 850, 85.0 (850 over 10), and 70.83 (850 over 12). Replacing a missing amount with 0 turns "unknown" into "free", which pulls the mean down by about 14 (from 85.0 to 70.83). Whether that is right depends on what a missing amount means; the tools will not decide for you.

```python
"""practice_null_average.py: the 12 orders have 10 amounts and 2 missing ones. Standard library only."""
import sqlite3

amounts = [120.0, 80.0, None, 45.0, 45.0, 300.0, 60.0, 25.0, 90.0, None, 70.0, 15.0]
con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE t (amount REAL)")
con.executemany("INSERT INTO t VALUES (?)", [(a,) for a in amounts])
print("COUNT(*), COUNT(amount):", con.execute("SELECT COUNT(*), COUNT(amount) FROM t").fetchone())
print("SUM(amount):", con.execute("SELECT SUM(amount) FROM t").fetchone()[0])
print("AVG(amount):", con.execute("SELECT AVG(amount) FROM t").fetchone()[0])
print("AVG(COALESCE(amount, 0)):", round(con.execute("SELECT AVG(COALESCE(amount, 0)) FROM t").fetchone()[0], 2))
```

```text
COUNT(*), COUNT(amount): (12, 10)
SUM(amount): 850.0
AVG(amount): 85.0
AVG(COALESCE(amount, 0)): 70.83
```

</details>

**Implementation and debugging**

**6.** `SELECT region, COUNT(*) FROM customers GROUP BY region` returns four groups and six accounts. This pandas translation counts five. Find the bug.

```python
"""practice_debug_groupby.py: SELECT region, COUNT(*) FROM customers GROUP BY region. The pandas version reports 5 accounts for 6 rows. Find why."""
from shop import *

con = connect()
customers, _ = frames(con)

print("SQL counts:", dict(con.execute("SELECT region, COUNT(*) FROM customers GROUP BY region").fetchall()))
counts = customers.groupby("region").size()
print("pandas counts:", counts.to_dict(), "| total", int(counts.sum()), "of", len(customers), "rows")
```

```text
SQL counts: {None: 1, 'north': 2, 'south': 2, 'west': 1}
pandas counts: {'north': 2, 'south': 2, 'west': 1} | total 5 of 6 rows
```

<details><summary>Solution</summary>

`groupby` drops the row whose key is missing (Eli, whose region is unknown). `dropna=False` keeps it as a group and the total is 6 of 6.

```python
"""practice_debug_groupby_fixed.py: the same count with the missing key kept as its own group."""
from shop import *

con = connect()
customers, _ = frames(con)

counts = customers.groupby("region", dropna=False).size()
print("pandas counts:", counts.to_dict(), "| total", int(counts.sum()), "of", len(customers), "rows")
```

```text
pandas counts: {'north': 2, 'south': 2, 'west': 1, nan: 1} | total 6 of 6 rows
```

</details>

**7.** "Customers whose orders add up to more than 150" is `GROUP BY customer_id HAVING SUM(amount) > 150` and returns customers 1 (200) and 3 (360). This translation returns one customer with a total of 300. Find the bug.

```python
"""practice_debug_having.py: customers whose paid-or-not total is over 150. SQL says customers 1 and 3. The pandas translation says only customer 3, with the wrong total."""
from shop import *

con = connect()
_, orders = frames(con)

print(sql(con, "SELECT customer_id, SUM(amount) AS total FROM orders GROUP BY customer_id HAVING SUM(amount) > 150 ORDER BY customer_id").to_string(index=False))
wrong = orders[orders["amount"] > 150].groupby("customer_id")["amount"].sum()
print(wrong.to_string())
```

```text
 customer_id  total
           1  200.0
           3  360.0
customer_id
3.0    300.0
```

<details><summary>Solution</summary>

The filter `amount > 150` was applied to the rows before the grouping. Only order 15 (300) passes, so customer 3 is left with 300 instead of 360 and customer 1 disappears. `HAVING` is a filter on the grouped totals.

```python
"""practice_debug_having_fixed.py: HAVING filters the groups after they are built, not the rows before."""
from shop import *

con = connect()
_, orders = frames(con)

totals = orders.groupby("customer_id")["amount"].sum()
print(totals[totals > 150].to_string())
```

```text
customer_id
1.0    200.0
3.0    360.0
```

</details>

**A decision**

<details><summary><strong>8. A dashboard needs revenue per region for the last 30 days from an orders table of 40 million rows in a database. A colleague proposes `pd.read_sql("SELECT * FROM orders", con)` and a `groupby`. What do you say?</strong></summary>

Aggregate in the database. The result is a handful of rows; the colleague's plan moves all 40 million. In the measurement of section 12, 300,000 rows took 20.9 MB, so 40 million rows of the same width would take about 2.8 GB of memory, and the aggregate in SQL moved 4 rows instead of 300,000 and was faster on this machine. Pull rows into pandas when you need them there: features for a model, a reshape, a plot, an iterative exploration of what a filter has already made small. Either way, assert once on a small sample that the SQL and the pandas agree, as `same` does.

</details>

**An independent exercise**

<details><summary><strong>9. Translate this query into pandas and assert it with `same`: paid orders joined to customers, grouped by region, keeping regions with at least two orders, biggest revenue first.</strong></summary>

```sql
SELECT c.region, COUNT(*) AS n_orders, SUM(o.amount) AS revenue
FROM orders o JOIN customers c ON c.customer_id = o.customer_id
WHERE o.status = 'paid'
GROUP BY c.region
HAVING COUNT(*) >= 2
ORDER BY revenue DESC
```

Work out the answer by hand first: the paid orders of customers 1 to 5 are 120, 80 (Asha, north), 45, 45 (Ben, north), 300 (Chen, south), 25 (Dara, south) and 90 (Eli, no region). That is north: 4 orders and 290; south: 2 orders and 325; and the missing region: 1 order, removed by `HAVING`. Ordered by revenue: south, then north.

```python
"""practice_independent.py: a join, a filter, a group, a HAVING and an ORDER BY, translated and asserted equal."""
from shop import *

con = connect()
customers, orders = frames(con)

a = sql(con, """
    SELECT c.region, COUNT(*) AS n_orders, SUM(o.amount) AS revenue
    FROM orders o JOIN customers c ON c.customer_id = o.customer_id
    WHERE o.status = 'paid'
    GROUP BY c.region
    HAVING COUNT(*) >= 2
    ORDER BY revenue DESC""")

paid = orders[orders["status"] == "paid"]                                   # WHERE (it runs before the join is read; same rows either way)
joined = paid.merge(customers, on="customer_id", how="inner")               # JOIN
grouped = (joined.groupby("region", dropna=False)                          # GROUP BY, keeping a missing region as a group like SQL does
           .agg(n_orders=("order_id", "size"), revenue=("amount", "sum")).reset_index())
b = grouped[grouped["n_orders"] >= 2].sort_values("revenue", ascending=False)   # HAVING, ORDER BY
same(a, b)
print(a.to_string(index=False))
```

```text
same: 2 rows x 3 columns
region  n_orders  revenue
 south         2    325.0
 north         4    290.0
```

`groupby(..., dropna=False)` is there to make the translation exact: here the missing region has only one order and `HAVING` removes it anyway, so the default would also pass, but only by luck of the data.

</details>

### Interview questions

**Beginner**

<details><summary><strong>10. What is the difference between `WHERE` and `HAVING`, and how do you write each in pandas?</strong></summary>

`WHERE` filters rows before grouping: a boolean mask on the DataFrame. `HAVING` filters groups after aggregation: a boolean mask on the grouped result. In section 4, the condition `amount >= 50` as a `WHERE` left 6 of 12 rows for the grouping, and `HAVING COUNT(*) >= 2` removed a group of one row after it was counted.

</details>

<details><summary><strong>11. What do `COUNT(*)`, `COUNT(col)` and pandas' `len`, `size` and `count` have in common?</strong></summary>

`COUNT(*)`, `len` and `size` count rows (12). `COUNT(col)` and `count()` count the non-missing values (10 of the amounts). After a `groupby`, `size()` returns one count per group and `count()` returns one count per column.

</details>

<details><summary><strong>12. Which join type does `merge` use by default?</strong></summary>

An inner join. `how="left"`, `"right"` and `"outer"` give the other three; the rows were 10, 12, 11 and 13 on the shop tables.

</details>

**Intermediate**

<details><summary><strong>13. Your merge returned more rows than the left table. How do you find out why and stop it happening again?</strong></summary>

The right table has duplicate keys. Count the rows per key on both sides (`value_counts`), compare the sum of the products with the row count (section 5), and look at the keys that repeat. To stop it, deduplicate the right table or pick its current row, and pass `validate="many_to_one"` so that the next duplicate raises a `MergeError` instead of doubling a total (revenue 765 became 1,325 in section 10).

</details>

<details><summary><strong>14. How do you keep the first order of each customer in pandas?</strong></summary>

Sort by the ordering column, then number the rows within each customer with `groupby(...).cumcount() + 1` (the `nth_order` column of section 8, `ROW_NUMBER()` in SQL) and keep the rows where the number is 1. `drop_duplicates(subset="customer_id")` after the sort does the same in one call. Say which order you sort by: without a sort, "first" has no meaning in either tool.

</details>

<details><summary><strong>15. A number in a pandas report differs from the SQL report by a few rows. What do you check first?</strong></summary>

The five defaults of sections 9 to 11: groups dropped for a missing key, `!=` keeping missing rows, a merge matching missing keys or multiplying rows, and a sum of nothing being 0. Then write the pair as in this lesson: one SQL query, one pandas chain, `same`. The first row where they differ points at the cause.

</details>

### Advanced practice

<details><summary><strong>16. A left join of orders with the customers table, where customers 1 and 3 each appear twice, returns how many rows? Give the formula.</strong></summary>

Every left row meets `max(r_k, 1)` right rows, because a left row without a partner still appears once: $\text{rows} = \sum_{k \in \text{left}} l_k \max(r_k, 1)$. Here 3·2 + 2·1 + 2·2 + 1·1 + 2·1 + 1·1 (customer 7) + 1·1 (missing id) = 17, and the program agrees.

```python
"""practice_left_formula.py: rows of a LEFT join with repeated keys on the right = sum over left keys of (left rows x max(right rows, 1))."""
from shop import *

con = connect()
customers, orders = frames(con)
dup = pd.concat([customers, customers[customers["customer_id"].isin([1, 3])]], ignore_index=True)

left_counts = orders["customer_id"].value_counts(dropna=False)
right_counts = dup["customer_id"].value_counts()
formula = int(sum(n * max(right_counts.get(k, 0), 1) for k, n in left_counts.items()))
print("formula:", formula, "| pandas left merge:", len(orders.merge(dup, on="customer_id", how="left")))
```

```text
formula: 17 | pandas left merge: 17
```

</details>

<details><summary><strong>17. Why does a pandas nullable boolean column follow SQL's three-valued logic, while a column of `True`, `False` and `None` does not?</strong></summary>

The nullable `boolean` dtype stores a real "unknown" (`pd.NA`) and defines `&`, `|` and `~` on it as SQL does: `NULL AND FALSE` is false, `NULL OR TRUE` is true, anything else with `NULL` is `NULL`. A plain column holding `None` is an `object` column with no such rules, and `&` on it treats the missing value as false (the last output of section 14). Section 14 prints both tables.

</details>

---

## 14. Three-Valued Logic and pandas' Nullable Types (Advanced)

In SQL, `AND`, `OR` and `NOT` work on three values: true, false and unknown. The rule is that an unknown result occurs only when the other operand cannot decide it: `FALSE AND anything` is false and `TRUE OR anything` is true. SQLite's own page on NULL handling states, for instance, that `null OR true` is true. pandas' nullable `boolean` dtype implements the same truth tables, and the program prints both next to each other and asserts that all nine rows agree.

```python
"""advanced_three_valued.py: AND, OR and NOT with an unknown value, in SQLite and in pandas' nullable boolean type."""
import sqlite3

import pandas as pd

con = sqlite3.connect(":memory:")
values = [("TRUE", 1, True), ("FALSE", 0, False), ("NULL", None, None)]
sql_rows = []
for (name_a, a, _), (name_b, b, _) in [(x, y) for x in values for y in values]:
    got_and, got_or = con.execute("SELECT ? AND ?, ? OR ?", (a, b, a, b)).fetchone()
    sql_rows.append((name_a, name_b, got_and, got_or))

x = pd.array([v[2] for v in values for _ in values], dtype="boolean")
y = pd.array([w[2] for _ in values for w in values], dtype="boolean")
pandas_and, pandas_or = (x & y), (x | y)

def show(v):
    return "NULL" if v is None or v is pd.NA else ("TRUE" if v else "FALSE")

print("a       b       | SQL a AND b   a OR b  | pandas a & b  a | b")
for i, (na, nb, s_and, s_or) in enumerate(sql_rows):
    print(f"{na:7s} {nb:7s} | {show(s_and):13s} {show(s_or):7s} | {show(pandas_and[i]):13s} {show(pandas_or[i])}")
    assert show(s_and) == show(pandas_and[i]) and show(s_or) == show(pandas_or[i])
print("NOT NULL:", con.execute("SELECT NOT NULL").fetchone()[0], "| ~pd.NA:", ~pd.array([None], dtype="boolean")[0])
print("a plain bool column cannot hold the unknown: pd.Series([True, None]).dtype ->", pd.Series([True, None]).dtype)
print("object-dtype & with None:", end=" ")
try:
    print((pd.Series([True, False, None]) & pd.Series([None, None, None])).tolist())
except Exception as error:
    print(type(error).__name__)
```

```text
a       b       | SQL a AND b   a OR b  | pandas a & b  a | b
TRUE    TRUE    | TRUE          TRUE    | TRUE          TRUE
TRUE    FALSE   | FALSE         TRUE    | FALSE         TRUE
TRUE    NULL    | NULL          TRUE    | NULL          TRUE
FALSE   TRUE    | FALSE         TRUE    | FALSE         TRUE
FALSE   FALSE   | FALSE         FALSE   | FALSE         FALSE
FALSE   NULL    | FALSE         NULL    | FALSE         NULL
NULL    TRUE    | NULL          TRUE    | NULL          TRUE
NULL    FALSE   | FALSE         NULL    | FALSE         NULL
NULL    NULL    | NULL          NULL    | NULL          NULL
NOT NULL: None | ~pd.NA: <NA>
a plain bool column cannot hold the unknown: pd.Series([True, None]).dtype -> object
object-dtype & with None: [False, False, False]
```

The two practical consequences:

- If you read a table with `dtype_backend="numpy_nullable"` (section 9), integer columns with `NULL` become `Int64` and not `float64`, and comparisons on them return a nullable boolean, so a filter written as a mask treats an unknown row as not selected, as SQL's `WHERE` does. Convert with `.fillna(False)` when you need a plain mask, and decide what unknown means at that point.
- A column of `True`, `False` and `None` as `object` dtype has no such rules. The last two lines of the output show that `pd.Series([True, None])` has dtype `object` and that `&` on such a series turns the missing values into false. If a missing flag matters, build the column with `dtype="boolean"`.

---

## Cheat Sheet

> [!cheatsheet] SQL to pandas
> ### The moves
> - `WHERE`: `df[mask]`. `HAVING`: filter the grouped frame. `ORDER BY ... LIMIT`: `sort_values(...).head(n)`.
> - `GROUP BY`: `groupby(key, dropna=False).agg(name=(col, "size"))`, then `reset_index()`.
> - `COUNT(*)`: `size`. `COUNT(col)`: `count`. `COUNT(DISTINCT)`: `nunique`. `DISTINCT`: `drop_duplicates`. `CASE`: `np.select`.
> - Joins: `merge(how="inner" | "left" | "right" | "outer", validate="many_to_one", indicator=True)`.
> - Windows: `cumcount() + 1`, `cumsum()`, `shift(1)`, `rank(method="min")`, `transform("sum")`.
> - Prove it: SQLite on the same table, then `same(sql_result, pandas_result)`.
>
> ### Decide
> - Aggregate in the database until the result fits in memory, then use pandas.
> - Write the expected row count of a join before running it: the sum over keys of left rows times right rows.
> - Say what a missing value means before filling it: `fillna(0)` turns unknown into zero.
>
> ### Numbers worth remembering
> - Shop tables: 12 orders, 6 customers; joins give 10, 12, 11 and 13 rows in both tools.
> - Duplicating customers 1 and 3: inner 15 rows (from 12 orders), revenue 765 becomes 1,325; left join 17 rows.
> - Missing values: `!=` 3 rows in SQL and 4 in pandas; `NOT IN` with a `NULL` returns 0 rows and `NOT EXISTS` 1; 4 groups against 3; an inner join on missing keys 1 row against 2.
> - `AVG` 85.0 over 10 amounts; 70.83 if the 2 missing ones become 0.
> - 300,000 rows pulled: 20.9 MB; the aggregate in SQL moved 4 rows.
>
> ### Traps
> - `groupby` drops the missing key; `merge` matches missing with missing; `sum()` of nothing is 0.
> - `amount == np.nan` is never true; use `isna()`.
> - `amount / groupby(...).sum()` aligns on labels and returns plausible wrong numbers; use `transform`.
> - A filter keeps the old row labels; `loc` is by label, `iloc` by position.
>
> ### Before you ship
> - [ ] Each translation asserted equal to its SQL on a small table with missing values in it.
> - [ ] `dropna=False` or a count of the groups against the count of the table.
> - [ ] `validate=` on every merge that is meant to be many-to-one.
> - [ ] The row count before and after every merge.
> - [ ] A running sum or a total of possibly-missing values written the way you mean it.

## Further Reading and Sources

- [pandas: comparison with SQL](https://pandas.pydata.org/docs/getting_started/comparison/comparison_with_sql.html): the official mapping of `WHERE`, `GROUP BY`, joins and analytic functions; it states that `NULL` checking is done with `isna()` and `notna()`, explains why `size()` and not `count()` is the translation of `COUNT(*)` after a groupby, and gives `cumcount() + 1` and `rank(method="min")` for `ROW_NUMBER` and `RANK` (sections 3, 8 and 9).
- [pandas: `merge`](https://pandas.pydata.org/docs/reference/api/pandas.merge.html): the warning that rows whose key is null on both sides are matched against each other, unlike SQL, and the `validate` options `one_to_one`, `one_to_many`, `many_to_one` and `many_to_many` (sections 9 and 10).
- [pandas: `DataFrame.groupby`](https://pandas.pydata.org/docs/reference/api/pandas.DataFrame.groupby.html): the `dropna` parameter (missing keys are dropped by default, and treated as a key when `False`) and `as_index=False` as effectively "SQL-style" grouped output (sections 9 and 11).
- [SQLite: NULL handling](https://www.sqlite.org/nulls.html): the page that compares how SQL engines treat `NULL`, including that `SELECT DISTINCT` and `UNION` treat `NULL`s as indistinct and that `null OR true` is true (sections 9 and 14).
- [SQLite: window functions](https://www.sqlite.org/windowfunctions.html): the definitions of `row_number`, `rank` (the row number of the first peer, so ties leave gaps) and `lag` (`NULL` when there is no previous row) used in section 8.

## Next

Next in the track is [Data Cleaning, Missing Values and Outliers](../06-data-cleaning-missing-values-and-outliers/README.md), where the missing values this lesson kept running into are given a strategy. Or return to the [Python Data Stack and EDA overview](../README.md).

[← Previous Module](../05-pandas-groupby-merge-pivot-and-windows/README.md) | [Track Overview](../README.md) | [Next Module →](../06-data-cleaning-missing-values-and-outliers/README.md)
