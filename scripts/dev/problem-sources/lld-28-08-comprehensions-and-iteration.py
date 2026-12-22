# LLD 28.8 (Comprehensions and iteration): three comprehension forms side by side, a lazy sliding-window generator, and an iterable that can be looped over again and again.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-28-08-comprehensions-and-iteration.py
LECTURE = 'lld/28-python-basics-step-by-step/08-comprehensions-and-iteration/README.md'

PROBLEMS = [
P(
    slug='comp-two-kinds-of-if', title='Comprehensions: Two Kinds of If', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write three tiny functions over a price list: a trailing if that filters, an if/else that chooses a value, and a set comprehension that removes repeats.',
    related=[
        {'slug': 'python-lambda-and-comprehensions', 'why': 'The same comprehension forms on a longer pipeline.'},
        {'slug': 'keep-first-appearance', 'why': 'Filtering while keeping order, without a comprehension.'},
    ],
    statement=r'''A shop keeps its menu as a list of `(name, price)` pairs, with the price in whole cents. Write three functions. Each is one comprehension.

- `affordable(items, budget)` returns the **names** whose price is at most `budget`, in the original order. A trailing `if` **filters**: an item that fails it is gone.
- `label_all(items, budget)` returns a dict `{name: "ok" or "over"}`. An `if/else` in front **chooses a value**: every item stays, and `"ok"` means the price is at most `budget`. If a name appears twice, the later pair wins.
- `first_letters(items)` returns the **set** of upper-case first letters of the names (a name is read after `strip()`, so `" tea"` gives `"T"`).

All three check their input first:

- `items` must be a `list`, else `TypeError`.
- Every element must be a `tuple` of exactly two things: a `str` name that is not blank, and an `int` price that is `>= 0` (a `bool` is not a price). Anything else is a `ValueError`.
- `budget` must be an `int` that is `>= 0` (not a `bool`), else `ValueError`. `first_letters` has no budget.

**Examples**

```python
menu = [("tea", 250), ("milk", 120), ("cake", 480)]
affordable(menu, 300)            # ['tea', 'milk']
label_all(menu, 300)             # {'tea': 'ok', 'milk': 'ok', 'cake': 'over'}
first_letters(menu)              # {'T', 'M', 'C'}
```''',
    starter=r'''def affordable(items, budget):
    ...


def label_all(items, budget):
    ...


def first_letters(items):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

menu = [("tea", 250), ("milk", 120), ("cake", 480)]
assert affordable(menu, 300) == ["tea", "milk"]
assert label_all(menu, 300) == {"tea": "ok", "milk": "ok", "cake": "over"}
assert first_letters(menu) == {"T", "M", "C"}
assert affordable(menu, 250) == ["tea", "milk"] and affordable(menu, 249) == ["milk"]
assert affordable(menu, 0) == [] and affordable(menu, 480) == ["tea", "milk", "cake"]
assert affordable([], 100) == [] and label_all([], 100) == {} and first_letters([]) == set()
assert affordable([("free", 0)], 0) == ["free"] and label_all([("free", 0)], 0) == {"free": "ok"}
assert label_all(menu, 119) == {"tea": "over", "milk": "over", "cake": "over"}
assert label_all(menu, 120)["milk"] == "ok" and label_all(menu, 121)["milk"] == "ok"
twice = [("tea", 900), ("milk", 100), ("tea", 100)]
assert label_all(twice, 500) == {"tea": "ok", "milk": "ok"}
assert affordable(twice, 500) == ["milk", "tea"]
assert label_all([("tea", 100), ("tea", 900)], 500) == {"tea": "over"}
assert first_letters([("tea", 1), ("tin", 2), ("Tom", 3), ("ale", 4)]) == {"T", "A"}
assert first_letters([(" tea", 1), ("\tmilk", 2)]) == {"T", "M"}
assert isinstance(first_letters(menu), set) and isinstance(label_all(menu, 1), dict)
got = affordable(menu, 300)
got.append("x")
assert affordable(menu, 300) == ["tea", "milk"] and len(menu) == 3
for func in (lambda m: affordable(m, 1), lambda m: label_all(m, 1), first_letters):
    assert raises(TypeError, func, "tea:250")
    assert raises(TypeError, func, (("tea", 250),))
    assert raises(TypeError, func, None)
    assert raises(ValueError, func, [("tea", 250), "milk"])
    assert raises(ValueError, func, [["tea", 250]])
    assert raises(ValueError, func, [("tea",)])
    assert raises(ValueError, func, [("tea", 250, 1)])
    assert raises(ValueError, func, [("", 250)])
    assert raises(ValueError, func, [("   ", 250)])
    assert raises(ValueError, func, [(5, 250)])
    assert raises(ValueError, func, [("tea", -1)])
    assert raises(ValueError, func, [("tea", 2.5)])
    assert raises(ValueError, func, [("tea", True)])
    assert raises(ValueError, func, [("tea", "250")])
    assert raises(ValueError, func, [("ok", 1), ("tea", None)])
for bad in (-1, 1.5, "10", None, True):
    assert raises(ValueError, affordable, menu, bad), bad
    assert raises(ValueError, label_all, menu, bad), bad
assert raises(ValueError, affordable, [("", 1)], -1)''',
    solution=r'''def _check(items):
    if not isinstance(items, list):
        raise TypeError("items must be a list")
    for pair in items:
        if not isinstance(pair, tuple) or len(pair) != 2:
            raise ValueError("each item must be a (name, price) tuple")
        name, price = pair
        if not isinstance(name, str) or not name.strip():
            raise ValueError("name must be a non-blank string")
        if type(price) is not int or price < 0:
            raise ValueError("price must be a whole number of cents, 0 or more")


def _check_budget(budget):
    if type(budget) is not int or budget < 0:
        raise ValueError("budget must be a whole number of cents, 0 or more")


def affordable(items, budget):
    _check(items)
    _check_budget(budget)
    return [name for name, price in items if price <= budget]


def label_all(items, budget):
    _check(items)
    _check_budget(budget)
    return {name: ("ok" if price <= budget else "over") for name, price in items}


def first_letters(items):
    _check(items)
    return {name.strip()[0].upper() for name, price in items}''',
    explanation=r'''The two `if`s do different jobs. At the **end** of a comprehension, `if price <= budget` is a filter: the item is skipped, so the result can be shorter. In **front**, `"ok" if price <= budget else "over"` is an expression that picks a value for every item, so the result keeps its length. Mixing them up is the classic mistake, and the tests with `budget` at 119, 120 and 121 show it.

The dict comprehension builds `{name: label}` pair by pair, so a repeated name overwrites the earlier one, which is why `label_all(twice, 500)` ends with `"tea": "ok"`. The set comprehension keeps one copy of each letter. The validation lives in a plain helper, not inside the comprehension: a comprehension that needs three conditions and two error messages is the "too clever" case from the lesson.''',
    hints=[
        r'''`[name for name, price in items if ...]` filters; `{name: (a if cond else b) for ...}` chooses a value.''',
        r'''Write one helper that checks `items` and use it in all three functions, so the checks stay the same.''',
        r'''Reject a `bool` price with `type(price) is not int`, because `True` is an `int` in Python.''',
    ],
),
P(
    slug='iter-sliding-windows', title='Generators: Lazy Sliding Windows', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a generator that yields every run of size neighbouring items from any iterable, pulling from the source only when the next window is asked for.',
    related=[
        {'slug': 'python-generators-and-iterators', 'why': 'Lazy batching, the cousin that cuts a stream into pieces.'},
        {'slug': 'fix-exhausted-generator', 'why': 'What happens when you loop over a generator twice.'},
    ],
    statement=r'''Write `windows(iterable, size)`, a generator of **sliding windows**: every run of `size` neighbouring items, as a tuple, moving one step at a time.

```python
list(windows([1, 2, 3, 4], 2))   # [(1, 2), (2, 3), (3, 4)]
list(windows("abcd", 3))         # [('a', 'b', 'c'), ('b', 'c', 'd')]
```

Rules:

- `iterable` can be any iterable, including an endless one and a one-shot iterator. Do **not** turn it into a list.
- It must be **lazy**: asking for the first window pulls exactly `size` items from the source, and each further window pulls exactly one more. Nothing is read before the first `next()`.
- If the source has fewer than `size` items, there are no windows (an empty generator, not an error). `size == 1` gives one tuple per item.
- Each window is a new `tuple`; a window you keep must not change when the generator moves on.
- `size` must be an `int` that is `>= 1` (a `bool` is not allowed), else `ValueError`. The error must be raised **when `windows(...)` is called**, not later at the first `next()`. `iterable` that cannot be iterated raises `TypeError` at the call too.

**Examples**

```python
w = windows(iter(range(10)), 3)
next(w)    # (0, 1, 2)
next(w)    # (1, 2, 3)
```''',
    starter=r'''def windows(iterable, size):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Source:
    """An iterator that counts how many items were taken from it."""
    def __init__(self, items):
        self._it = iter(items)
        self.taken = 0
    def __iter__(self):
        return self
    def __next__(self):
        value = next(self._it)
        self.taken += 1
        return value

assert list(windows([1, 2, 3, 4], 2)) == [(1, 2), (2, 3), (3, 4)]
assert list(windows("abcd", 3)) == [("a", "b", "c"), ("b", "c", "d")]
assert list(windows([1, 2, 3], 3)) == [(1, 2, 3)]
assert list(windows([1, 2, 3], 4)) == [] and list(windows([], 2)) == []
assert list(windows([5, 6, 7], 1)) == [(5,), (6,), (7,)]
assert list(windows(range(5), 2)) == [(0, 1), (1, 2), (2, 3), (3, 4)]
assert list(windows({"a": 1, "b": 2, "c": 3}, 2)) == [("a", "b"), ("b", "c")]
assert all(type(w) is tuple for w in windows(range(4), 2))
src = Source(range(10))
w = windows(src, 3)
assert src.taken == 0
assert next(w) == (0, 1, 2) and src.taken == 3
assert next(w) == (1, 2, 3) and src.taken == 4
assert next(w) == (2, 3, 4) and src.taken == 5
one = Source(range(5))
w1 = windows(one, 1)
assert next(w1) == (0,) and one.taken == 1
assert next(w1) == (1,) and one.taken == 2
short = Source([1, 2])
ws = windows(short, 3)
assert short.taken == 0
assert list(ws) == [] and short.taken == 2
import itertools
endless = windows(itertools.count(), 3)
assert next(endless) == (0, 1, 2) and next(endless) == (1, 2, 3)
kept = []
for item in windows([1, 2, 3, 4], 2):
    kept.append(item)
assert kept == [(1, 2), (2, 3), (3, 4)]
g = windows([1, 2, 3], 2)
assert list(g) == [(1, 2), (2, 3)] and list(g) == []
assert sum(sum(w) for w in windows([1, 2, 3, 4, 5], 3)) == 6 + 9 + 12
for bad in (0, -1, 2.0, "2", None, True):
    assert raises(ValueError, windows, [1, 2, 3], bad), bad
assert raises(TypeError, windows, 5, 2) and raises(TypeError, windows, None, 2)
assert raises(ValueError, windows, 5, 0)''',
    solution=r'''from collections import deque


def windows(iterable, size):
    if type(size) is not int or size < 1:
        raise ValueError("size must be a whole number, 1 or more")
    source = iter(iterable)
    return _slide(source, size)


def _slide(source, size):
    window = deque(maxlen=size)
    for item in source:
        window.append(item)
        if len(window) == size:
            yield tuple(window)''',
    explanation=r'''A generator function does not run until the first `next()`, so the checks cannot live inside it: `windows` is an ordinary function that validates, calls `iter(iterable)` (which raises `TypeError` for a number) and then returns the inner generator. This is the usual "validate now, work later" shape.

Laziness comes from the `for item in source` loop inside the generator: each pass pulls one item, and the generator pauses at `yield`. A `deque(maxlen=size)` forgets the oldest item by itself, so the first window costs `size` pulls and each later one costs one. Yielding `tuple(window)` makes a fresh object, so a kept window never changes. The `Source` class in the tests counts the pulls, which is how you can tell a lazy generator from one that quietly built a list first.''',
    hints=[
        r'''A `collections.deque(maxlen=size)` drops its oldest item when a new one arrives.''',
        r'''Validate in a normal function and return a second, inner generator, so the error appears at the call.''',
        r'''Yield only when the deque is full, and yield `tuple(window)` so the caller gets a copy.''',
    ],
),
P(
    slug='iter-reusable-countdown', title='Iterators: A Countdown You Can Loop Twice', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build an iterable class (not an iterator) so that every for loop gets a fresh iterator, two loops can run side by side, and list, len, sum and in all work.',
    related=[
        {'slug': 'flatten-nested-list-iterator', 'why': 'Another iterator you write by hand.'},
        {'slug': 'python-generators-and-iterators', 'why': 'The generator version of the same idea.'},
    ],
    statement=r'''Write `Countdown(start, step=1)`, an object that counts **down** from `start` while the value is at least `1`, moving by `step`.

```python
list(Countdown(5))        # [5, 4, 3, 2, 1]
list(Countdown(5, 2))     # [5, 3, 1]
```

It must be an **iterable**, not an iterator: it is the book, not the bookmark.

- `iter(c)` returns a **new** iterator every time. Looping over the same `Countdown` twice gives the same numbers twice, and two loops running side by side do not disturb each other.
- `c` itself has no `__next__`: `next(c)` raises `TypeError`. The object `iter(c)` returns is an iterator: `iter(it) is it`, and when it is used up, `next` raises `StopIteration` and keeps doing so.
- `len(c)` is the number of values (`Countdown(5, 2)` has 3; `Countdown(0)` has 0). `3 in c` and `sum(c)` must work too.
- `start` must be an `int` that is `>= 0` and `step` an `int` that is `>= 1` (no `bool`), else `ValueError`.
- `repr(c)` is `Countdown(5)` when the step is 1, and `Countdown(5, step=2)` otherwise.

**Examples**

```python
c = Countdown(3)
a, b = iter(c), iter(c)
next(a), next(a), next(b)     # (3, 2, 3)
```''',
    starter=r'''class Countdown:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

c = Countdown(5)
assert list(c) == [5, 4, 3, 2, 1] and list(c) == [5, 4, 3, 2, 1]
assert list(Countdown(5, 2)) == [5, 3, 1] and list(Countdown(6, 2)) == [6, 4, 2]
assert list(Countdown(0)) == [] and list(Countdown(1)) == [1] and list(Countdown(3, 5)) == [3]
assert [x for x in Countdown(3)] == [3, 2, 1]
assert len(c) == 5 and len(Countdown(5, 2)) == 3 and len(Countdown(6, 2)) == 3 and len(Countdown(0)) == 0 and len(Countdown(1)) == 1 and len(Countdown(3, 5)) == 1
assert 3 in c and 1 in c and 5 in c and 0 not in c and 6 not in c
assert 4 not in Countdown(5, 2) and 3 in Countdown(5, 2)
assert sum(c) == 15 and sum(Countdown(5, 2)) == 9 and max(c) == 5 and sorted(c) == [1, 2, 3, 4, 5]
a, b = iter(c), iter(c)
assert a is not b and iter(c) is not iter(c)
assert next(a) == 5 and next(a) == 4 and next(b) == 5 and next(a) == 3 and next(b) == 4
assert iter(a) is a
assert not hasattr(c, "__next__") and raises(TypeError, next, c)
it = iter(Countdown(2))
assert next(it) == 2 and next(it) == 1
assert raises(StopIteration, next, it) and raises(StopIteration, next, it)
assert list(it) == []
pairs = [(x, y) for x in Countdown(2) for y in Countdown(2)]
assert pairs == [(2, 2), (2, 1), (1, 2), (1, 1)]
d = Countdown(4)
assert list(zip(d, d)) == [(4, 4), (3, 3), (2, 2), (1, 1)]
assert repr(Countdown(5)) == "Countdown(5)" and repr(Countdown(5, 2)) == "Countdown(5, step=2)" and repr(Countdown(0)) == "Countdown(0)"
for bad in (-1, 1.5, "3", None, True):
    assert raises(ValueError, Countdown, bad), bad
for bad in (0, -1, 1.5, "2", None, True):
    assert raises(ValueError, Countdown, 5, bad), bad''',
    solution=r'''class Countdown:
    def __init__(self, start, step=1):
        if type(start) is not int or start < 0:
            raise ValueError("start must be a whole number, 0 or more")
        if type(step) is not int or step < 1:
            raise ValueError("step must be a whole number, 1 or more")
        self._start = start
        self._step = step

    def __iter__(self):
        value = self._start
        while value >= 1:
            yield value
            value -= self._step

    def __len__(self):
        return (self._start + self._step - 1) // self._step if self._start >= 1 else 0

    def __repr__(self):
        if self._step == 1:
            return f"Countdown({self._start})"
        return f"Countdown({self._start}, step={self._step})"''',
    explanation=r'''The point of the lesson's book-and-bookmark picture is that `__iter__` must hand out a **new bookmark** each time. Making `__iter__` a generator method does exactly that: every call starts a fresh generator with its own `value`, so two loops, a nested loop and `zip(d, d)` all work. If the class instead stored a position on `self` and returned `self` from `__iter__`, it would be a one-shot iterator: the second loop would find it used up, and `zip(d, d)` would produce the wrong pairs.

The generator returned by `iter(c)` is a real iterator: `iter(it) is it`, and after it finishes it keeps raising `StopIteration`. `in`, `sum`, `max` and `sorted` need nothing extra because they just loop. `__len__` is arithmetic: the values are `start, start - step, ...` while at least 1, which is `ceil(start / step)` of them, written as `(start + step - 1) // step` to stay in integers.''',
    hints=[
        r'''Make `__iter__` a generator method; each call then returns a brand-new iterator.''',
        r'''Do not define `__next__` on the class itself: that would make the object its own iterator.''',
        r'''The count of values is `ceil(start / step)` for `start >= 1`, and 0 for `start == 0`.''',
    ],
),
]
