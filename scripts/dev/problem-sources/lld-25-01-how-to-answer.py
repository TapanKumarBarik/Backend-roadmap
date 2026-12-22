# LLD 25.1 (How to answer any pattern question): the five-beat answer, a branch turned into a table, and knowing when plain code wins.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-01-how-to-answer.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/01-how-to-answer-any-pattern-question/README.md'

PROBLEMS = [
P(
    slug='pattern-answer-five-beats', title='Patterns: Grade a Five-Beat Answer', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Check a spoken pattern answer against the five beats: problem, name, structure, trade-off, and where you have seen it.',
    related=[
        {'slug': 'smell-report', 'why': 'Also says the smell before the fix.'},
        {'slug': 'interview-time-plan', 'why': 'Also plans an interview answer.'},
    ],
    statement=r'''The lecture's answer has five beats, in this order: `problem`, `name`, `structure`, `trade_off`, `seen_in`. Write `grade(answer)`.

`answer` is a list of `(beat, text)` pairs in the order they were spoken. Each `beat` must be one of the five names and each `text` a non-empty string after `strip()`, a beat may appear **once** only; otherwise `ValueError`.

Return a dict:

- `"missing"`: the beats that were not spoken, in the canonical order above (a list);
- `"name_first"`: `True` when `name` was spoken **before** `problem` (including when `problem` is missing altogether and `name` is present);
- `"score"`: `5 - len(missing)`, minus 1 more when `name_first` is `True`, never below 0.

**Examples**

```python
grade([("problem", "a growing if/elif"), ("name", "Strategy"), ("structure", "an interface and two classes"),
       ("trade_off", "more classes"), ("seen_in", "sorting key functions")])
# {'missing': [], 'name_first': False, 'score': 5}
grade([("name", "Singleton")])
# {'missing': ['problem', 'structure', 'trade_off', 'seen_in'], 'name_first': True, 'score': 0}
```''',
    starter=r'''def grade(answer):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

full = [("problem", "a growing if/elif"), ("name", "Strategy"), ("structure", "an interface and two classes"), ("trade_off", "more classes"), ("seen_in", "sorting key functions")]
assert grade(full) == {"missing": [], "name_first": False, "score": 5}
assert grade([("seen_in", "x"), ("trade_off", "t"), ("structure", "s"), ("problem", "p"), ("name", "N")]) == {"missing": [], "name_first": False, "score": 5}
assert grade([("name", "Singleton")]) == {"missing": ["problem", "structure", "trade_off", "seen_in"], "name_first": True, "score": 0}
assert grade([]) == {"missing": ["problem", "name", "structure", "trade_off", "seen_in"], "name_first": False, "score": 0}
assert grade([("problem", "p")]) == {"missing": ["name", "structure", "trade_off", "seen_in"], "name_first": False, "score": 1}
assert grade([("name", "N"), ("problem", "p"), ("structure", "s"), ("trade_off", "t"), ("seen_in", "x")]) == {"missing": [], "name_first": True, "score": 4}
assert grade([("problem", "p"), ("structure", "s"), ("name", "N")]) == {"missing": ["trade_off", "seen_in"], "name_first": False, "score": 3}
assert grade([("name", "N"), ("trade_off", "t")]) == {"missing": ["problem", "structure", "seen_in"], "name_first": True, "score": 1}
assert grade([("seen_in", "x"), ("trade_off", "t"), ("structure", "s"), ("name", "N"), ("problem", "p")]) == {"missing": [], "name_first": True, "score": 4}
assert grade([("name", "N"), ("structure", "s"), ("trade_off", "t"), ("seen_in", "x")]) == {"missing": ["problem"], "name_first": True, "score": 3}
assert grade([("name", "N")] + [("problem", "p")])["score"] == 1
assert grade([("name", "  N  "), ("problem", " p ")]) == {"missing": ["structure", "trade_off", "seen_in"], "name_first": True, "score": 1}
assert grade([("structure", "s"), ("trade_off", "t"), ("seen_in", "x")]) == {"missing": ["problem", "name"], "name_first": False, "score": 3}
assert grade((("problem", "p"), ("name", "n")))["missing"] == ["structure", "trade_off", "seen_in"]
for bad in ([("idea", "x")], [("problem", "")], [("problem", "   ")], [("problem", 5)], [("problem", None)], [("problem", "a"), ("problem", "b")], [("name",)], ["name"], None, 5, [("PROBLEM", "x")], [(1, "x")]):
    assert raises(ValueError, grade, bad), bad
src = [("problem", "p")]
grade(src)
assert src == [("problem", "p")]
res = grade(full)
assert type(res["missing"]) is list and type(res["score"]) is int and res["name_first"] is False''',
    solution=r'''BEATS = ["problem", "name", "structure", "trade_off", "seen_in"]


def grade(answer):
    if not isinstance(answer, (list, tuple)):
        raise ValueError("answer must be a list of (beat, text) pairs")
    spoken = []
    for pair in answer:
        if not isinstance(pair, (list, tuple)) or len(pair) != 2:
            raise ValueError("each item must be a (beat, text) pair")
        beat, text = pair
        if beat not in BEATS or type(beat) is not str:
            raise ValueError("unknown beat")
        if type(text) is not str or not text.strip():
            raise ValueError("each beat needs some text")
        if beat in spoken:
            raise ValueError("a beat may appear only once")
        spoken.append(beat)

    missing = [beat for beat in BEATS if beat not in spoken]
    name_first = "name" in spoken and ("problem" not in spoken or spoken.index("name") < spoken.index("problem"))
    score = max(0, 5 - len(missing) - (1 if name_first else 0))
    return {"missing": missing, "name_first": name_first, "score": score}''',
    explanation=r'''The five beats are the lecture's checklist made executable. The one **judgement** in it is `name_first`: naming the pattern before the problem is the habit the lecture warns about, because it sounds like recall rather than understanding, so it costs a point. When `problem` was never said at all, any spoken `name` counts as first.

The validation matters as much as the grading: a misspelt beat, an empty text or a repeated beat would otherwise be silently counted as a full answer. A real interview tool works the same way: reject malformed input loudly, then score what remains.''',
    hints=[
        r'''Collect the spoken beats in order while validating each pair.''',
        r'''`missing` is the canonical list filtered by what was not spoken.''',
        r'''`name_first` compares the two positions with `index`, and handles a missing `problem` separately.''',
    ],
),
P(
    slug='pattern-branch-to-table', title='Patterns: Turn a Growing Branch Into a Table', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Replace an if/elif price ladder with data, so a new tier is one more row and no change to the code.',
    related=[
        {'slug': 'lld-checkout-discounts', 'why': 'Also replaces a branch with pluggable rules.'},
        {'slug': 'pricing-strategies', 'why': 'The same fee idea as strategy objects.'},
    ],
    statement=r'''Many "patterns" are a lookup table in disguise. Write `tier_price(tiers, qty)`.

`tiers` is a list of `(upto, unit_price)` pairs in **increasing** `upto` order; the last pair has `upto` of `None` (no limit). The price of `qty` units is `qty * unit_price` of the **first** tier with `qty <= upto`.

- `qty` must be an `int` of at least 1 (`bool` is not allowed), otherwise `ValueError`.
- `tiers` must be a non-empty list or tuple of pairs, `upto` positive ints strictly increasing, unit prices numbers that are not negative, and only the last `upto` may (and must) be `None`; anything else raises `ValueError`.
- The tiers are not changed.

**Examples**

```python
tiers = [(10, 5.0), (100, 4.0), (None, 3.0)]
tier_price(tiers, 10)    # 50.0
tier_price(tiers, 11)    # 44.0
tier_price(tiers, 500)   # 1500.0
```''',
    starter=r'''def tier_price(tiers, qty):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

tiers = [(10, 5.0), (100, 4.0), (None, 3.0)]
assert tier_price(tiers, 1) == 5.0 and tier_price(tiers, 10) == 50.0
assert tier_price(tiers, 11) == 44.0 and tier_price(tiers, 100) == 400.0
assert tier_price(tiers, 101) == 303.0 and tier_price(tiers, 500) == 1500.0
assert tier_price([(None, 2)], 7) == 14 and tier_price([(None, 0)], 3) == 0
assert tier_price([(1, 9), (None, 1)], 1) == 9 and tier_price([(1, 9), (None, 1)], 2) == 2
assert tier_price(((5, 2.0), (None, 1.0)), 5) == 10.0
assert tier_price([(3, 1), (6, 2), (9, 3), (None, 4)], 7) == 21 and tier_price([(3, 1), (6, 2), (9, 3), (None, 4)], 9) == 27
extended = tiers[:-1] + [(1000, 2.5), (None, 2.0)]
assert tier_price(extended, 500) == 1250.0 and tier_price(extended, 1001) == 2002.0 and tiers == [(10, 5.0), (100, 4.0), (None, 3.0)]
for bad in (0, -1, 1.5, "3", None, True):
    assert raises(ValueError, tier_price, tiers, bad), bad
for bad in ([], (), None, "x", 5, [(None,)], [5], [(None, 1, 2)], [(10, 5.0)], [(None, 1), (None, 2)], [(10, 5), (10, 4), (None, 3)], [(20, 5), (10, 4), (None, 3)], [(0, 5), (None, 3)], [(-5, 5), (None, 3)], [(1.5, 5), (None, 3)], [(10, -1), (None, 3)], [(10, "x"), (None, 3)], [(None, 3), (10, 5)], [(True, 5), (None, 3)], [(10, True), (None, 3)]):
    assert raises(ValueError, tier_price, bad, 1), bad''',
    solution=r'''def tier_price(tiers, qty):
    if type(qty) is not int or qty < 1:
        raise ValueError("qty must be an int of at least 1")
    if not isinstance(tiers, (list, tuple)) or not tiers:
        raise ValueError("tiers must be a non-empty list or tuple")
    previous = 0
    for position, tier in enumerate(tiers):
        if not isinstance(tier, (list, tuple)) or len(tier) != 2:
            raise ValueError("each tier is an (upto, unit_price) pair")
        upto, price = tier
        if type(price) not in (int, float) or price < 0:
            raise ValueError("a unit price is a number that is not negative")
        last = position == len(tiers) - 1
        if last:
            if upto is not None:
                raise ValueError("the last tier must have no limit")
        else:
            if type(upto) is not int or upto <= previous:
                raise ValueError("limits must be positive and strictly increasing")
            previous = upto
    for upto, price in tiers:
        if upto is None or qty <= upto:
            return qty * price''',
    explanation=r'''The branch `if qty <= 10: ... elif qty <= 100: ...` is **data pretending to be code**. Moving the numbers into a list of `(upto, price)` rows means a new tier is a new row (`extended` in the tests) and the function never changes: that is the open/closed idea without a single new class. The lecture's advice is to reach for a class hierarchy only when the rows would need different *behaviour*, not different numbers.

Validating the table up front is what makes this safe to hand to non-programmers: unsorted limits or a missing final `None` would otherwise give silently wrong prices.''',
    hints=[
        r'''Validate the whole table first, keeping the previous limit to check the order.''',
        r'''Only the last tier may have `None` as its limit, and it must.''',
        r'''Then return `qty * price` for the first tier whose limit is `None` or at least `qty`.''',
    ],
),
P(
    slug='pattern-worth-it', title='Patterns: Is a Pattern Worth It Here?', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Decide between plain code, a lookup table and a real pattern, and say why plain code sometimes wins.',
    related=[
        {'slug': 'smell-report', 'why': 'Also matches a situation to a response.'},
        {'slug': 'pricing-strategies', 'why': 'A case where behaviour, not data, varies.'},
    ],
    statement=r'''Write `advice(variants, differs_by, change_expected)` that returns one of `"plain code"`, `"lookup table"` or `"pattern"`.

- `variants`: how many cases there are, an `int` of at least 1 (`bool` not allowed).
- `differs_by`: `"data"` (the cases differ only in numbers or names) or `"behaviour"` (they run different logic).
- `change_expected`: a `bool`, whether new cases are likely to appear.

Anything else raises `ValueError`. Rules, in this order:

1. one variant and no change expected: `"plain code"`;
2. the cases differ by data: `"lookup table"`;
3. otherwise: `"pattern"`.

**Examples**

```python
advice(1, "behaviour", False)   # 'plain code'
advice(4, "data", True)         # 'lookup table'
advice(3, "behaviour", False)   # 'pattern'
```''',
    starter=r'''def advice(variants, differs_by, change_expected):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert advice(1, "behaviour", False) == "plain code" and advice(1, "data", False) == "plain code"
assert advice(4, "data", True) == "lookup table" and advice(2, "data", False) == "lookup table"
assert advice(1, "data", True) == "lookup table"
assert advice(3, "behaviour", False) == "pattern" and advice(2, "behaviour", True) == "pattern"
assert advice(1, "behaviour", True) == "pattern"
assert advice(100, "behaviour", True) == "pattern" and advice(100, "data", False) == "lookup table"
for bad in (0, -1, 1.0, "2", None, True):
    assert raises(ValueError, advice, bad, "data", False), bad
for bad in ("Data", "other", "", None, 5, ["data"]):
    assert raises(ValueError, advice, 2, bad, False), bad
for bad in (0, 1, "yes", None, "True"):
    assert raises(ValueError, advice, 2, "data", bad), bad
assert raises(ValueError, advice, 0, "nonsense", 3)''',
    solution=r'''def advice(variants, differs_by, change_expected):
    if type(variants) is not int or variants < 1:
        raise ValueError("variants must be an int of at least 1")
    if differs_by not in ("data", "behaviour") or type(differs_by) is not str:
        raise ValueError("differs_by must be 'data' or 'behaviour'")
    if type(change_expected) is not bool:
        raise ValueError("change_expected must be a bool")
    if variants == 1 and not change_expected:
        return "plain code"
    if differs_by == "data":
        return "lookup table"
    return "pattern"''',
    explanation=r'''The decision is deliberately short, because that is the lecture's point: the right answer is very often **not** a pattern. One case that nobody expects to grow needs no structure at all. Cases that differ only in numbers are a table (see `tier_price`). Only different **logic**, or logic that is expected to multiply, earns a class per case.

The rules run in order, so the first matching one wins: a single behaviour that is expected to change skips "plain code" and lands on "pattern", while a single data case with change coming becomes a table.''',
    hints=[
        r'''Validate the three inputs first, then apply the rules in order.''',
        r'''Rule 1 needs both conditions: exactly one variant and no change expected.''',
        r'''After rule 1, data means a table and everything else means a pattern.''',
    ],
),
]
