# Python Refresher, lesson 05 (Functions): three problems on defaults, a missing return and a closure.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/py-refresher-05-functions.py
LECTURE = 'learn/00-python-refresher/05-functions/README.md'

PROBLEMS = [
P(
    slug='clamp-value', title='Clamp a Value', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a function that keeps a number between a low and a high limit, with early returns and a clear error for impossible limits.',
    related=[
        {'slug': 'fresh-tag-list', 'why': 'Another small function where a detail of how Python treats defaults decides the answer.'},
        {'slug': 'make-counter', 'why': 'A function that gives back another function.'},
    ],
    statement=r'''Write `clamp(value, low, high)` which returns:

- `low` if `value` is below `low`,
- `high` if `value` is above `high`,
- `value` itself otherwise.

If `low` is greater than `high` there is no right answer, so raise `ValueError`. The function must **return** its answer, not print it.

**Examples**

```python
clamp(5, 0, 10)      # 5
clamp(-3, 0, 10)     # 0
clamp(42, 0, 10)     # 10
clamp(2.5, 0, 1)     # 1
```''',
    starter=r'''def clamp(value, low, high):
    """Return value limited to the range low..high."""
    ...''',
    tests=r'''assert clamp(5, 0, 10) == 5
assert clamp(-3, 0, 10) == 0
assert clamp(42, 0, 10) == 10
assert clamp(0, 0, 10) == 0
assert clamp(10, 0, 10) == 10
assert clamp(2.5, 0, 1) == 1
assert clamp(0.5, 0, 1) == 0.5
assert clamp(-5, -10, -1) == -5
assert clamp(5, 3, 3) == 3
assert clamp(1, 3, 3) == 3
assert clamp("m", "a", "f") == "f"
assert clamp(7, 0, 10) is not None
try:
    clamp(1, 5, 2)
    assert False, 'a low above the high must raise ValueError'
except ValueError:
    pass
for v in range(-20, 21):
    assert clamp(v, -5, 7) == max(-5, min(v, 7)), v''',
    solution=r'''def clamp(value, low, high):
    if low > high:
        raise ValueError("low must not be greater than high")
    if value < low:
        return low
    if value > high:
        return high
    return value''',
    explanation=r'''A function stops the moment it reaches `return`, so the special cases are handled first, one after the other, and the last line is the ordinary case. The limits are checked before anything else, because there is no sensible answer when `low > high` and a quiet wrong answer is worse than an error.

The same idea fits in one expression, `max(low, min(value, high))`. A function that only `print`s the answer would give the caller `None`, which is the most common mistake with functions.''',
    hints=[
        r'''Check the special cases first and `return` from each.''',
        r'''What should happen if `low` is above `high`? Raise an error before comparing `value`.''',
        r'''The function must `return` the number. `print` would give the caller `None`.''',
    ],
),
P(
    slug='fresh-tag-list', title='A Fresh List Each Call', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a function whose optional list argument starts empty on every call, avoiding the mutable default argument bug.',
    related=[
        {'slug': 'clamp-value', 'why': 'Another small function, with early returns.'},
        {'slug': 'make-counter', 'why': 'A function that remembers something between calls on purpose.'},
    ],
    statement=r'''Write `add_tag(tag, tags=None)` which adds `tag` to a list of tags and returns the list.

- If a list is passed in as `tags`, add the tag **to that same list** and return it.
- If no list is passed in, start from a **new empty list on every call**: two calls without `tags` must never see each other's tags.
- Do not use `[]` as the default value in the `def` line.

**Examples**

```python
add_tag("a")                 # ['a']
add_tag("b")                 # ['b']   (not ['a', 'b'])
mine = ["x"]
add_tag("y", mine)           # ['x', 'y']   and mine is now ['x', 'y']
```''',
    starter=r'''def add_tag(tag, tags=None):
    """Add tag to tags (or to a new list) and return the list."""
    ...''',
    tests=r'''assert add_tag("a") == ["a"]
assert add_tag("b") == ["b"]
assert add_tag("c") == ["c"]
mine = ["x"]
out = add_tag("y", mine)
assert out == ["x", "y"] and mine == ["x", "y"] and out is mine
empty = []
add_tag("z", empty)
assert empty == ["z"]
first = add_tag("one")
second = add_tag("two")
assert first == ["one"] and second == ["two"] and first is not second
assert add_tag("q", tags=["p"]) == ["p", "q"]
assert add_tag("", None) == [""]
import inspect
assert inspect.signature(add_tag).parameters["tags"].default is None
for i in range(100):
    assert add_tag(i) == [i]''',
    solution=r'''def add_tag(tag, tags=None):
    if tags is None:
        tags = []
    tags.append(tag)
    return tags''',
    explanation=r'''A default value is made **once**, when `def` runs, and shared by every call that does not pass its own. With `tags=[]` the second call would get the list the first one filled. The fix is `None` as the default and a fresh `[]` made inside the function.

Test `tags is None`, not `if not tags:`. An empty list that the caller **did** pass is false, and the function would throw it away and fill a different list, so the caller's list would stay empty.''',
    hints=[
        r'''The default is created once, not at each call. What value is safe to share?''',
        r'''Use `None` as the default, and make a new list inside the function when you get `None`.''',
        r'''Test `is None`, not truthiness: an empty list passed in by the caller must still be the one that is filled.''',
    ],
),
P(
    slug='make-counter', title='Make a Counter', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a function that returns another function, which remembers how far it has counted between calls, using a closure and nonlocal.',
    related=[
        {'slug': 'clamp-value', 'why': 'A plain function: this one gives back a function.'},
        {'slug': 'fresh-tag-list', 'why': 'Another place where state must belong to one call or one counter, not be shared.'},
    ],
    statement=r'''Write `make_counter(start=0, step=1)` which returns a **function**. Each call of that function gives back the next number: first `start`, then `start + step`, then `start + 2 * step`, and so on.

- Two counters made by two calls of `make_counter` count **independently**.
- `step` can be negative or zero. No global variables.

**Examples**

```python
tick = make_counter()
tick(), tick(), tick()          # 0, 1, 2
by_ten = make_counter(100, 10)
by_ten(), by_ten()              # 100, 110
tick()                          # 3  (the other counter does not touch it)
```''',
    starter=r'''def make_counter(start=0, step=1):
    """Return a function that gives the next number each time it is called."""
    ...''',
    tests=r'''tick = make_counter()
assert [tick(), tick(), tick()] == [0, 1, 2]
by_ten = make_counter(100, 10)
assert [by_ten(), by_ten()] == [100, 110]
assert tick() == 3
down = make_counter(5, -2)
assert [down(), down(), down()] == [5, 3, 1]
same = make_counter(7, 0)
assert [same(), same()] == [7, 7]
a = make_counter()
b = make_counter()
assert [a(), a(), a(), b(), a(), b()] == [0, 1, 2, 0, 3, 1]
assert callable(make_counter())
assert make_counter(start=4)() == 4
c = make_counter(0.5, 0.25)
assert [c(), c(), c()] == [0.5, 0.75, 1.0]
many = make_counter()
for _ in range(100000):
    many()
assert many() == 100000''',
    solution=r'''def make_counter(start=0, step=1):
    value = start - step

    def next_value():
        nonlocal value
        value += step
        return value

    return next_value''',
    explanation=r'''`next_value` is a function made **inside** `make_counter`, and it remembers the variable `value` of the call that made it (a **closure**). Every call of `make_counter` makes its own `value`, so two counters never mix.

`value += step` assigns to `value`, which would make it a new local name inside `next_value` and raise `UnboundLocalError`. `nonlocal value` says "this is the `value` of the enclosing function". Starting at `start - step` makes the first answer `start`.''',
    hints=[
        r'''Define a function inside `make_counter` and return it (without calling it).''',
        r'''The inner function needs a variable that outlives one call. Where can it live?''',
        r'''Assigning to a name from the outer function needs the `nonlocal` keyword.''',
    ],
),
]
