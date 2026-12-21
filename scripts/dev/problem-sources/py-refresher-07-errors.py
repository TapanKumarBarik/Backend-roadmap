# Python Refresher, lesson 07 (Errors, files and modules): three problems on try/except, raising and reading text lines.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/py-refresher-07-errors.py
LECTURE = 'learn/00-python-refresher/07-errors-files-and-modules/README.md'

PROBLEMS = [
P(
    slug='to-int-or-default', title='Whole Number or Default', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Turn text into a whole number, and give back a default for anything that is not one, catching only the errors you expect.',
    related=[
        {'slug': 'sum-valid-numbers', 'why': 'The same try and except, used for every item of a list.'},
        {'slug': 'load-scores', 'why': 'Reads lines of text and reports the bad ones instead of crashing.'},
    ],
    statement=r'''Write `to_int(value, default=0)` which returns `value` as a whole number, or `default` when that is not possible.

- `"42"`, `" 42 "` and `"-7"` are fine (`int` already ignores spaces round the number).
- `"abc"`, `""`, `"2.5"` and `None` are not: return `default`.
- A whole number given as an `int` is returned as it is. A `float` such as `3.0` is not text: return `default` unless it has no fraction, then return `int(value)`.
- Catch **only** the errors you expect, so that a real bug is not hidden. (Think: which error does `int("abc")` raise, and which one does `int(None)` raise?)

**Examples**

```python
to_int("42")              # 42
to_int("2.5")             # 0
to_int("abc", default=-1) # -1
to_int(None)              # 0
```''',
    starter=r'''def to_int(value, default=0):
    """Return value as an int, or default when it is not a whole number."""
    ...''',
    tests=r'''assert to_int("42") == 42
assert to_int(" 42 ") == 42
assert to_int("-7") == -7
assert to_int("+3") == 3
assert to_int("abc") == 0
assert to_int("") == 0
assert to_int("2.5") == 0
assert to_int("abc", default=-1) == -1
assert to_int("", -1) == -1
assert to_int(None) == 0
assert to_int(None, default=5) == 5
assert to_int(12) == 12
assert to_int(3.0) == 3
assert to_int(3.5) == 0
assert to_int(True) == 1
assert to_int("1_000") == 1000
assert to_int("0x10") == 0
assert to_int([1]) == 0
assert to_int("9" * 30) == int("9" * 30)''',
    solution=r'''def to_int(value, default=0):
    if isinstance(value, float):
        return int(value) if value == int(value) else default
    try:
        return int(value)
    except (ValueError, TypeError):
        return default''',
    explanation=r'''`int` raises `ValueError` when the text is not a whole number (`int("abc")`, `int("2.5")`, `int("")`) and `TypeError` when the value is not text or a number at all (`int(None)`, `int([1])`). Naming those two errors handles every expected case and lets a real bug (a `NameError` from a typo, say) surface.

`int(3.5)` would cut the fraction off without complaint (`3`), which is not what "is this a whole number?" means, so a float is checked first. A bare `except:` would also swallow `KeyboardInterrupt` and your own mistakes.''',
    hints=[
        r'''Which error does `int("abc")` raise? And which does `int(None)` raise?''',
        r'''Catch those errors by name in an `except`, and `return default` there.''',
        r'''Floats are a special case: `int(3.5)` does not raise, it quietly cuts. Check floats before the `try`.''',
    ],
),
P(
    slug='sum-valid-numbers', title='Sum the Valid Numbers', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Add up the whole numbers in a list of text items and report which items were skipped, with a narrow try and except inside a loop.',
    related=[
        {'slug': 'to-int-or-default', 'why': 'The same idea for one value.'},
        {'slug': 'load-scores', 'why': 'The same idea for the lines of a text.'},
    ],
    statement=r'''Write `sum_valid(items)` which looks at a list of values (usually text) and returns a pair `(total, skipped)`:

- `total` is the sum of the items that are whole numbers (`"10"`, `" 7 "`, `"-3"`, or real `int`s),
- `skipped` is a list of the other items, **as they were given**, in their original order.
- Do not stop at the first bad item. `items` can be empty.

**Examples**

```python
sum_valid(["10", "x", "5", "", "2.5", "7"])    # (22, ['x', '', '2.5'])
sum_valid([])                                   # (0, [])
sum_valid([1, "2", None])                       # (3, [None])
```''',
    starter=r'''def sum_valid(items):
    """Return (sum of the whole numbers, list of the items that were skipped)."""
    ...''',
    tests=r'''assert sum_valid(["10", "x", "5", "", "2.5", "7"]) == (22, ["x", "", "2.5"])
assert sum_valid([]) == (0, [])
assert sum_valid([1, "2", None]) == (3, [None])
assert sum_valid(["a", "b"]) == (0, ["a", "b"])
assert sum_valid(["1", "2", "3"]) == (6, [])
assert sum_valid([" 7 ", "-3", "+4"]) == (8, [])
assert sum_valid(["1e3"]) == (0, ["1e3"])
assert sum_valid([[1], {}, 5]) == (5, [[1], {}])
assert sum_valid(["0", "-0"]) == (0, [])
items = ["1", "x"]
sum_valid(items)
assert items == ["1", "x"]
big = ["1", "x"] * 50000
total, skipped = sum_valid(big)
assert total == 50000 and len(skipped) == 50000''',
    solution=r'''def sum_valid(items):
    total = 0
    skipped = []
    for item in items:
        try:
            total += int(item)
        except (ValueError, TypeError):
            skipped.append(item)
    return total, skipped''',
    explanation=r'''The `try` goes **inside** the loop, around the one line that can fail, so a bad item is skipped and the loop carries on with the next. A `try` around the whole loop would stop at the first bad item. Only `ValueError` (text that is not a number) and `TypeError` (`None`, a list) are caught: nothing else is expected, so nothing else is hidden.

`total += int(item)` is inside the `try`, but only `int(item)` can raise, so adding there is safe. `skipped` keeps the original items, not their text.''',
    hints=[
        r'''Where must the `try` go so that a bad item does not end the loop?''',
        r'''Which two errors can `int(item)` raise for the items in this problem?''',
        r'''Keep the item itself in `skipped`, not a changed version of it.''',
    ],
),
P(
    slug='load-scores', title='Load Scores', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Read lines like "Asha,72" into a dictionary, and report the numbers of the lines that are wrong instead of crashing.',
    related=[
        {'slug': 'sum-valid-numbers', 'why': 'The same try and except around one risky line.'},
        {'slug': 'to-int-or-default', 'why': 'The one-value version.'},
    ],
    statement=r'''A text file holds one score per line, written `name,score`. Write `load_scores(text)` which takes the **whole text** and returns a pair `(scores, bad_lines)`:

- `scores` is a dictionary from name to the score as an `int`. A name that appears twice keeps its **last** score.
- `bad_lines` is a list of the **line numbers** (counting from 1) that could not be read, in order. A line is bad if it has no comma, **more than one** comma, an empty name, or a score that is not a whole number.
- Spaces around the name and the score are ignored. **Blank lines are skipped** and are not bad, but they still count when numbering lines.

**Examples**

```python
load_scores("Asha,72\nRavi,85\nMeena,90")   # ({'Asha': 72, 'Ravi': 85, 'Meena': 90}, [])
load_scores("Asha,72\nbad line\nRavi,x\n")   # ({'Asha': 72}, [2, 3])
load_scores("")                               # ({}, [])
```''',
    starter=r'''def load_scores(text):
    """Return (scores, bad_lines) read from lines of 'name,score'."""
    ...''',
    tests=r'''assert load_scores("Asha,72\nRavi,85\nMeena,90") == ({"Asha": 72, "Ravi": 85, "Meena": 90}, [])
assert load_scores("Asha,72\nbad line\nRavi,x\n") == ({"Asha": 72}, [2, 3])
assert load_scores("") == ({}, [])
assert load_scores("\n\n") == ({}, [])
assert load_scores("Asha,72\n\nRavi,85") == ({"Asha": 72, "Ravi": 85}, [])
assert load_scores("\nbad") == ({}, [2])
assert load_scores(" Asha , 72 ") == ({"Asha": 72}, [])
assert load_scores("Asha,72\nAsha,80") == ({"Asha": 80}, [])
assert load_scores("Asha,1,2") == ({}, [1])
assert load_scores(",5") == ({}, [1])
assert load_scores("Asha,") == ({}, [1])
assert load_scores("Asha,7.5") == ({}, [1])
assert load_scores("Asha,-4") == ({"Asha": -4}, [])
assert load_scores("a,1\r\nb,2\r\n") == ({"a": 1, "b": 2}, [])
assert load_scores("x\ny\nz,3\nw") == ({"z": 3}, [1, 2, 4])
lines = ["n%d,%d" % (i, i) if i % 5 else "bad" for i in range(1, 50001)]
scores, bad = load_scores("\n".join(lines))
assert len(scores) == 40000 and len(bad) == 10000 and bad[:2] == [5, 10] and scores["n1"] == 1''',
    solution=r'''def load_scores(text):
    scores = {}
    bad_lines = []
    for number, line in enumerate(text.splitlines(), start=1):
        if not line.strip():
            continue
        parts = line.split(",")
        if len(parts) != 2:
            bad_lines.append(number)
            continue
        name = parts[0].strip()
        try:
            score = int(parts[1])
        except ValueError:
            bad_lines.append(number)
            continue
        if not name:
            bad_lines.append(number)
            continue
        scores[name] = score
    return scores, bad_lines''',
    explanation=r'''`splitlines()` cuts the text into lines (and copes with `\r\n`), and `enumerate(..., start=1)` numbers them from 1 as a person counts, so blank lines are skipped by `continue` and still counted. A line with a different number of commas than one cannot be a name and a score. The only line that can raise is `int(parts[1])`, so only that one is in the `try`, and only `ValueError` is caught.

Putting the dictionary assignment after the checks means a bad line never leaves half a record behind.''',
    hints=[
        r'''`text.splitlines()` and `enumerate(..., start=1)` give you each line and its number.''',
        r'''Skip blank lines with `continue`, but they still use up a line number.''',
        r'''Only `int(...)` can raise here. Keep the `try` around it alone, and catch `ValueError`.''',
    ],
),
]
