# Python Refresher, lesson 08 (Capstone: an expense tracker): three problems that are pieces of the tracker.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/py-refresher-08-capstone.py
LECTURE = 'learn/00-python-refresher/08-capstone-expense-tracker/README.md'

PROBLEMS = [
P(
    slug='parse-amount-to-cents', title='Parse an Amount into Cents', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Turn text such as "12.50" into whole cents without a float, and raise ValueError with a clear message for anything that is not a valid amount.',
    related=[
        {'slug': 'spending-by-month', 'why': 'Adds up the cents this function produces.'},
        {'slug': 'over-budget-categories', 'why': 'Compares those totals with a limit.'},
    ],
    statement=r'''The tracker keeps money as **whole cents**. Write `parse_amount(text)` which turns the text a person typed into cents, **without using a float**.

- Accepted: an optional leading space or space at the end, digits, and **at most two digits** after a single point: `"12.50"`, `"12.5"` (is 1250), `"12"`, `".5"` (is 50), `"0.05"`.
- The amount must be **more than zero** and **less than 1,000,000** dollars.
- Anything else raises `ValueError` (with any message): letters, a minus sign, two points, **three or more digits after the point**, an empty text, `"."`.

**Examples**

```python
parse_amount("12.50")     # 1250
parse_amount(" 8.9 ")     # 890
parse_amount("30")        # 3000
parse_amount("4.35")      # 435    (and not 434)
parse_amount("abc")       # raises ValueError
```''',
    starter=r'''def parse_amount(text):
    """Return text such as '12.50' as whole cents, or raise ValueError."""
    ...''',
    tests=r'''assert parse_amount("12.50") == 1250
assert parse_amount(" 8.9 ") == 890
assert parse_amount("30") == 3000
assert parse_amount("4.35") == 435
assert parse_amount("12.5") == 1250
assert parse_amount(".5") == 50
assert parse_amount("0.05") == 5
assert parse_amount("0.01") == 1
assert parse_amount("19.99") == 1999
assert parse_amount("999999.99") == 99999999
assert parse_amount("8.99") == 899
assert parse_amount("1.10") == 110
for bad in ["abc", "", ".", "-4", "1.234", "1.2.3", "0", "0.00", "1000000", "1000000.00", "12,50", "1e3", "+5", "--1", "5."]:
    try:
        parse_amount(bad)
        assert False, "should have raised ValueError for %r" % bad
    except ValueError:
        pass
for cents in range(1, 3000, 7):
    assert parse_amount("%d.%02d" % (cents // 100, cents % 100)) == cents, cents''',
    solution=r'''def parse_amount(text):
    text = text.strip()
    whole, point, fraction = text.partition(".")
    if not (whole + fraction).isdigit() or not (whole or fraction):
        raise ValueError(f"not an amount: {text!r}")
    if not whole.isdigit() and whole:
        raise ValueError(f"not an amount: {text!r}")
    if len(fraction) > 2 or (point and not fraction):
        raise ValueError(f"at most two digits after the point: {text!r}")
    if not (whole + fraction).isascii():
        raise ValueError(f"not an amount: {text!r}")
    cents = int(whole or "0") * 100 + int(fraction.ljust(2, "0") or "0")
    if not 0 < cents < 100_000_000:
        raise ValueError("amount must be between 0 and 1,000,000")
    return cents''',
    explanation=r'''`4.35 * 100` is `434.99999999999994`, so a float would lose a cent. Working on the **text** avoids the float altogether: `partition(".")` splits it into the whole part and the fraction, `fraction.ljust(2, "0")` makes `"5"` into `"50"`, and the answer is `whole * 100 + fraction`, all whole numbers.

Every check raises `ValueError` before anything is returned: only digits (which also rejects `-`, `+`, `e` and a second point), at most two after the point, and a range check last. `isascii` stops digits from other alphabets, which `isdigit` accepts.''',
    hints=[
        r'''Do not use `float`. `text.partition(".")` splits the text into the part before the point, the point and the part after.''',
        r'''`"5".ljust(2, "0")` is `"50"`: a one-digit fraction is tens of cents.''',
        r'''Check that the pieces are only digits first, then at most two after the point, then the range.''',
    ],
),
P(
    slug='spending-by-month', title='Spending by Month', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Total a list of expense records by month, using the first seven characters of the date as the key.',
    related=[
        {'slug': 'over-budget-categories', 'why': 'The same counting pattern, grouped by category.'},
        {'slug': 'parse-amount-to-cents', 'why': 'Makes the cents that are added up here.'},
    ],
    statement=r'''Each expense is a dictionary with a `"date"` (text `"YYYY-MM-DD"`) and `"cents"` (a whole number). Write `totals_by_month(expenses)` which returns a dictionary from `"YYYY-MM"` to the total cents of that month.

- The keys must come in **calendar order** (the earliest month first), not in the order the expenses were given.
- A month with no expenses does not appear. An empty list gives `{}`.
- Do not change `expenses`.

**Examples**

```python
totals_by_month([
    {"date": "2024-06-02", "cents": 5499},
    {"date": "2024-05-01", "cents": 1250},
    {"date": "2024-05-20", "cents": 899},
])
# {'2024-05': 2149, '2024-06': 5499}
```''',
    starter=r'''def totals_by_month(expenses):
    """Return {'YYYY-MM': total cents}, with the months in calendar order."""
    ...''',
    tests=r'''e = [{"date": "2024-06-02", "cents": 5499}, {"date": "2024-05-01", "cents": 1250}, {"date": "2024-05-20", "cents": 899}]
assert totals_by_month(e) == {"2024-05": 2149, "2024-06": 5499}
assert list(totals_by_month(e)) == ["2024-05", "2024-06"]
assert totals_by_month([]) == {}
assert totals_by_month([{"date": "2023-12-31", "cents": 1}, {"date": "2024-01-01", "cents": 2}]) == {"2023-12": 1, "2024-01": 2}
assert list(totals_by_month([{"date": "2024-01-01", "cents": 2}, {"date": "2023-12-31", "cents": 1}])) == ["2023-12", "2024-01"]
assert totals_by_month([{"date": "2024-05-01", "cents": 0}]) == {"2024-05": 0}
assert totals_by_month([{"date": "2024-05-01", "cents": 5, "category": "x"}] * 3) == {"2024-05": 15}
data = [{"date": "2024-02-01", "cents": 7}, {"date": "2024-01-01", "cents": 5}]
totals_by_month(data)
assert data == [{"date": "2024-02-01", "cents": 7}, {"date": "2024-01-01", "cents": 5}]
big = [{"date": "2024-%02d-%02d" % (1 + i % 12, 1 + i % 28), "cents": i} for i in range(100000)]
got = totals_by_month(big)
assert list(got) == ["2024-%02d" % m for m in range(1, 13)] and sum(got.values()) == sum(range(100000))''',
    solution=r'''def totals_by_month(expenses):
    totals = {}
    for expense in expenses:
        month = expense["date"][:7]
        totals[month] = totals.get(month, 0) + expense["cents"]
    return dict(sorted(totals.items()))''',
    explanation=r'''The same counting pattern as in lesson 03: the key is the month, which is the first seven characters of the date text (`"2024-05"` from `"2024-05-20"`), and `totals.get(month, 0) + cents` adds to what is there. Text of the form `YYYY-MM` sorts in calendar order, so `sorted(totals.items())` puts the months right, and `dict(...)` keeps that order.

Building a new dictionary, and never touching `expenses`, means the caller's list is as it was.''',
    hints=[
        r'''The month is the first seven characters of the date. A slice gives it.''',
        r'''Use the counting pattern: `totals.get(month, 0) + cents`.''',
        r'''Text like `"2024-05"` sorts in calendar order. Sort the items at the end.''',
    ],
),
P(
    slug='over-budget-categories', title='Over Budget', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Report the categories whose spending went over their budget, and by how much, from expense records and a dictionary of limits.',
    related=[
        {'slug': 'spending-by-month', 'why': 'The same total, grouped by month instead.'},
        {'slug': 'parse-amount-to-cents', 'why': 'Makes the cents that are compared here.'},
    ],
    statement=r'''Each expense is a dictionary with a `"category"` and `"cents"`. `budgets` is a dictionary from category to its limit in cents. Write `over_budget(expenses, budgets)` which returns a dictionary from category to **how many cents over** its limit it went.

- Only categories **strictly over** their limit appear (spending exactly the limit is fine).
- A category with a budget but no expenses is not over. A category with expenses but **no budget** is not reported.
- The keys come in the order of `budgets`. Do not change either argument.

**Examples**

```python
expenses = [
    {"category": "food", "cents": 1250},
    {"category": "food", "cents": 5499},
    {"category": "fun", "cents": 899},
]
over_budget(expenses, {"food": 6000, "fun": 1000, "transport": 500})   # {'food': 749}
```''',
    starter=r'''def over_budget(expenses, budgets):
    """Return {category: cents over its budget} for the categories that went over."""
    ...''',
    tests=r'''expenses = [{"category": "food", "cents": 1250}, {"category": "food", "cents": 5499}, {"category": "fun", "cents": 899}]
assert over_budget(expenses, {"food": 6000, "fun": 1000, "transport": 500}) == {"food": 749}
assert over_budget(expenses, {"food": 6749}) == {}
assert over_budget(expenses, {"food": 6748}) == {"food": 1}
assert over_budget([], {"food": 10}) == {}
assert over_budget(expenses, {}) == {}
assert over_budget(expenses, {"rent": 0}) == {}
assert over_budget([{"category": "a", "cents": 5}], {"a": 0}) == {"a": 5}
assert list(over_budget([{"category": "b", "cents": 9}, {"category": "a", "cents": 9}], {"b": 1, "a": 1})) == ["b", "a"]
assert over_budget([{"category": "a", "cents": 5}], {"a": 4.5}) == {"a": 0.5}
exp = [{"category": "x", "cents": 3}]
bud = {"x": 1}
over_budget(exp, bud)
assert exp == [{"category": "x", "cents": 3}] and bud == {"x": 1}
big = [{"category": "c%d" % (i % 100), "cents": 10} for i in range(100000)]
got = over_budget(big, {"c%d" % i: 9000 for i in range(100)})
assert len(got) == 100 and got["c7"] == 1000''',
    solution=r'''def over_budget(expenses, budgets):
    spent = {}
    for expense in expenses:
        category = expense["category"]
        spent[category] = spent.get(category, 0) + expense["cents"]

    alerts = {}
    for category, limit in budgets.items():
        if spent.get(category, 0) > limit:
            alerts[category] = spent[category] - limit
    return alerts''',
    explanation=r'''Two passes: first total the spending per category (the counting pattern), then compare each **budget** with what was spent. Looping over `budgets` gives the order the problem asks for, and means a category with no budget is never looked at. `spent.get(category, 0)` treats a category with no expenses as 0, which is never over.

The comparison is `>`, not `>=`: spending exactly the limit is allowed.''',
    hints=[
        r'''First total the spending of each category. Which pattern counts things with a dictionary?''',
        r'''Then loop over the budgets, and read what was spent with `get(category, 0)`.''',
        r'''Only report a category when it is strictly over: `>`, not `>=`.''',
    ],
),
]
