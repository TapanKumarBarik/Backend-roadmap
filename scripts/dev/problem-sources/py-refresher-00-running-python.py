# Python Refresher, lesson 00 (Running Python, values and types): three problems that use //, % and whole cents, the things the lesson teaches.
# Every answer is checked against a slower, different way on many small inputs.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/py-refresher-00-running-python.py
LECTURE = 'learn/00-python-refresher/00-running-python-values-and-types/README.md'

PROBLEMS = [
P(
    slug='seconds-to-clock', title='Seconds to a Clock', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Show a number of seconds as H:MM:SS with floor division and the remainder, the way a video player shows its length.',
    related=[
        {'slug': 'format-cents', 'why': 'The same floor division and remainder, with cents instead of seconds.'},
        {'slug': 'split-the-bill', 'why': 'Divide, keep the remainder, and give it out so that nothing is lost.'},
    ],
    statement=r'''A video player shows its length as `H:MM:SS`. Write `to_clock(total)`, which takes a whole number of seconds and returns that text.

- The hours are **not** limited to 23: 100,000 seconds is `27:46:40`.
- The minutes and the seconds always have two digits (`1:06:40`, `0:00:05`).
- `0 <= total <= 10,000,000`.

**Examples**

```python
to_clock(4000)      # '1:06:40'
to_clock(5)         # '0:00:05'
to_clock(100000)    # '27:46:40'
```''',
    starter=r'''def to_clock(total):
    """Return total seconds as 'H:MM:SS'."""
    ...''',
    tests=r'''assert to_clock(4000) == '1:06:40'
assert to_clock(5) == '0:00:05'
assert to_clock(0) == '0:00:00'
assert to_clock(59) == '0:00:59'
assert to_clock(60) == '0:01:00'
assert to_clock(3599) == '0:59:59'
assert to_clock(3600) == '1:00:00'
assert to_clock(100000) == '27:46:40'
assert to_clock(10000000) == '2777:46:40'
for t in range(0, 200000, 997):
    h, rest = divmod(t, 3600)
    m, s = divmod(rest, 60)
    assert to_clock(t) == str(h) + ':' + ('0' + str(m))[-2:] + ':' + ('0' + str(s))[-2:], t''',
    solution=r'''def to_clock(total):
    hours = total // 3600
    minutes = (total % 3600) // 60
    seconds = total % 60
    return f"{hours}:{minutes:02d}:{seconds:02d}"''',
    explanation=r'''Take the biggest unit first and keep what is left. `total // 3600` is the whole hours. `total % 3600` is what is left after them, and `// 60` of that is the whole minutes. `total % 60` is the seconds. The format `:02d` pads a number with a zero to two digits. The tests compare with `divmod`, a different way to get the same pieces.

A mistake to avoid: `(total // 60) % 60` also gives the minutes, but `total // 60` alone does not (it counts the hours in too).''',
    hints=[
        r'''How many whole hours are in `total`? Which operator gives you what is left after taking them away?''',
        r'''Do the same with the left-over seconds to get the minutes, and the seconds are what is left after that.''',
        r'''`f"{n:02d}"` writes a whole number with at least two digits, using a leading zero.''',
    ],
),
P(
    slug='format-cents', title='Format Cents', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Turn a whole number of cents into text like $1,234.50 without ever using a float, so that no cent is lost.',
    related=[
        {'slug': 'seconds-to-clock', 'why': 'The same // and % idea: a big unit and what is left.'},
        {'slug': 'split-the-bill', 'why': 'Another place where whole cents beat floats.'},
    ],
    statement=r'''A shop keeps every price in **whole cents**, because a float cannot hold money exactly. Write `format_cents(cents)`, which returns the amount as text with a dollar sign, a comma between thousands, and two digits after the point.

- A negative amount has the minus sign **before** the dollar sign: `-$0.05`.
- Do not use a float anywhere. `-10**12 <= cents <= 10**12`.

**Examples**

```python
format_cents(2767)       # '$27.67'
format_cents(5)          # '$0.05'
format_cents(123450)     # '$1,234.50'
format_cents(-5)         # '-$0.05'
```''',
    starter=r'''def format_cents(cents):
    """Return cents as text such as '$1,234.50'."""
    ...''',
    tests=r'''assert format_cents(2767) == '$27.67'
assert format_cents(5) == '$0.05'
assert format_cents(0) == '$0.00'
assert format_cents(100) == '$1.00'
assert format_cents(99) == '$0.99'
assert format_cents(123450) == '$1,234.50'
assert format_cents(100000000) == '$1,000,000.00'
assert format_cents(-5) == '-$0.05'
assert format_cents(-123456) == '-$1,234.56'
assert format_cents(435) == '$4.35'
assert format_cents(10 ** 12) == '$10,000,000,000.00'
for c in range(-5000, 5000, 7):
    text = format_cents(c)
    digits = text.replace('$', '').replace(',', '').replace('-', '')
    assert (text.startswith('-') == (c < 0)) and abs(c) == int(digits.replace('.', '')), (c, text)
    assert text.split('.')[1] == ('0' + str(abs(c) % 100))[-2:], (c, text)''',
    solution=r'''def format_cents(cents):
    sign = "-" if cents < 0 else ""
    dollars, rest = divmod(abs(cents), 100)
    return f"{sign}${dollars:,}.{rest:02d}"''',
    explanation=r'''Work with the size of the amount and put the sign on at the end, so `-5` does not become `-1.-5`. `divmod(abs(cents), 100)` gives the whole dollars and the cents left over, both whole numbers, so there is no rounding at all. `{dollars:,}` puts the commas in and `{rest:02d}` pads the cents to two digits.

Why not `cents / 100`? Because `4.35 * 100` is `434.99999999999994`: floats lose cents. Whole numbers do not.''',
    hints=[
        r'''Put the sign aside first, and work with the absolute value.''',
        r'''`divmod(n, 100)` gives the dollars and the cents in one step.''',
        r'''In an f-string, `:,` adds thousands separators and `:02d` pads with a zero.''',
    ],
),
P(
    slug='split-the-bill', title='Split the Bill', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Split a bill in whole cents between people so that the shares add up to the bill exactly, with the odd cents given to the first people.',
    related=[
        {'slug': 'format-cents', 'why': 'Prints each share as dollars and cents.'},
        {'slug': 'seconds-to-clock', 'why': 'The same floor division and remainder.'},
    ],
    statement=r'''A group shares a bill given in **whole cents**. Write `split_bill(cents, people)`, which returns a list with one share per person.

- The shares **add up to exactly `cents`**: no cent is lost or made up.
- Shares differ by at most one cent. The people at the **front** of the list pay the extra cent, one each, until the odd cents are used up.
- `0 <= cents <= 10**9` and `1 <= people <= 1000`.

**Examples**

```python
split_bill(1000, 3)    # [334, 333, 333]
split_bill(1000, 4)    # [250, 250, 250, 250]
split_bill(2, 5)       # [1, 1, 0, 0, 0]
```''',
    starter=r'''def split_bill(cents, people):
    """Return the share of each person, in whole cents."""
    ...''',
    tests=r'''assert split_bill(1000, 3) == [334, 333, 333]
assert split_bill(1000, 4) == [250, 250, 250, 250]
assert split_bill(2, 5) == [1, 1, 0, 0, 0]
assert split_bill(0, 3) == [0, 0, 0]
assert split_bill(7, 1) == [7]
assert split_bill(5, 5) == [1, 1, 1, 1, 1]
assert split_bill(10, 4) == [3, 3, 2, 2]
for cents in range(0, 60):
    for people in range(1, 14):
        shares = split_bill(cents, people)
        assert len(shares) == people and sum(shares) == cents, (cents, people)
        assert max(shares) - min(shares) <= 1 and shares == sorted(shares, reverse=True), (cents, people)
big = split_bill(10 ** 9, 999)
assert sum(big) == 10 ** 9 and len(big) == 999 and max(big) - min(big) == 1''',
    solution=r'''def split_bill(cents, people):
    each, extra = divmod(cents, people)
    return [each + 1 if i < extra else each for i in range(people)]''',
    explanation=r'''`divmod(cents, people)` gives the share everyone pays, `each`, and the cents left over, `extra`. The leftover is always less than `people`, so it can be handed out one cent each to the first `extra` people. Then the total is `each * people + extra`, which is `cents` again.

The float way, `cents / people`, gives shares such as `333.3333333333333` that cannot be paid and do not add up. Whole numbers with `//` and `%` always do.''',
    hints=[
        r'''Divide with `//` to find what everyone pays, and use `%` to find what is left over.''',
        r'''The left-over is smaller than the number of people, so one extra cent each is enough.''',
        r'''Give the extra cent to the people at the front: the person at position `i` gets it when `i < extra`.''',
    ],
),
]
