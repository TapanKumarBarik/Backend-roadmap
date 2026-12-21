# Python Refresher, lesson 02 (Lists, tuples and sets): three problems on sorting, a set for "seen", and slicing.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/py-refresher-02-lists.py
LECTURE = 'learn/00-python-refresher/02-lists-tuples-and-sets/README.md'

PROBLEMS = [
P(
    slug='second-largest-distinct', title='Second Largest Value', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Find the second largest different value in a list, where a repeated largest value counts once, using a set and sorted.',
    related=[
        {'slug': 'keep-first-appearance', 'why': 'Also uses a set to ignore repeats.'},
        {'slug': 'rotate-a-list', 'why': 'Another list job done with slices.'},
    ],
    statement=r'''Write `second_largest(values)` which returns the **second-largest different value** in a list of numbers. A value that appears many times counts once, so in `[9, 9, 5]` the second largest is `5`, not `9`.

- If there are fewer than two different values, return `None`.
- Do not change the list you were given.
- The list may hold up to 100,000 numbers, positive or negative.

**Examples**

```python
second_largest([7, 3, 9, 1, 9, 5])    # 7
second_largest([4, 4, 4])             # None
second_largest([-2, -8])              # -8
```''',
    starter=r'''def second_largest(values):
    """Return the second-largest different value, or None."""
    ...''',
    tests=r'''assert second_largest([7, 3, 9, 1, 9, 5]) == 7
assert second_largest([4, 4, 4]) is None
assert second_largest([-2, -8]) == -8
assert second_largest([]) is None
assert second_largest([5]) is None
assert second_largest([1, 2]) == 1
assert second_largest([2, 1]) == 1
assert second_largest([9, 9, 5]) == 5
assert second_largest([0, -1, -1, 0]) == -1
assert second_largest([1.5, 2.5, 2.5]) == 1.5
data = [3, 1, 2]
second_largest(data)
assert data == [3, 1, 2]
state = [7]


def rnd(m):
    state[0] = (state[0] * 7919 + 13) % 1000003
    return state[0] % m


for _ in range(300):
    vals = [rnd(7) - 3 for _ in range(1 + rnd(8))]
    distinct = sorted(set(vals))
    assert second_largest(vals) == (distinct[-2] if len(distinct) > 1 else None), vals
big = [rnd(1000) for _ in range(100000)]
assert second_largest(big) == 998''',
    solution=r'''def second_largest(values):
    distinct = sorted(set(values), reverse=True)
    if len(distinct) < 2:
        return None
    return distinct[1]''',
    explanation=r'''`set(values)` removes the repeats, so a repeated largest value counts once. `sorted(..., reverse=True)` returns a **new** list with the biggest first and leaves `values` alone (`values.sort()` would have changed it). Index `1` is the second. If the set has fewer than two items there is no second, so the answer is `None`.

A mistake to avoid: sorting without the `set` makes `[9, 9, 5]` answer `9`.''',
    hints=[
        r'''What should happen to the repeated 9 in `[9, 9, 5]`? Which built-in removes repeats?''',
        r'''`sorted(x, reverse=True)` gives a new list, biggest first.''',
        r'''Check how many different values there are before you take index 1.''',
    ],
),
P(
    slug='keep-first-appearance', title='Keep the First Appearance', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Remove duplicates from a list but keep the order of the first appearances, with a set that remembers what was seen.',
    related=[
        {'slug': 'second-largest-distinct', 'why': 'Another job where a set drops the repeats.'},
        {'slug': 'rotate-a-list', 'why': 'Another list job that builds a new list.'},
    ],
    statement=r'''Write `unique_in_order(items)` which returns a **new** list with every value of `items` once, in the order of its **first appearance**.

- `set(items)` is not enough: a set has no order.
- Values can be numbers, text or tuples (anything that can go in a set). Keep it fast: up to 100,000 items.
- Do not change the list you were given.

**Examples**

```python
unique_in_order(["b", "a", "b", "c", "a"])    # ['b', 'a', 'c']
unique_in_order([3, 1, 3, 2, 1, 3])           # [3, 1, 2]
unique_in_order([])                           # []
```''',
    starter=r'''def unique_in_order(items):
    """Return items without repeats, keeping the order of first appearance."""
    ...''',
    tests=r'''assert unique_in_order(["b", "a", "b", "c", "a"]) == ["b", "a", "c"]
assert unique_in_order([3, 1, 3, 2, 1, 3]) == [3, 1, 2]
assert unique_in_order([]) == []
assert unique_in_order([1]) == [1]
assert unique_in_order([1, 1, 1]) == [1]
assert unique_in_order([(1, 2), (1, 2), (2, 1)]) == [(1, 2), (2, 1)]
assert unique_in_order(["a", "A", "a"]) == ["a", "A"]
assert unique_in_order([0, False, 1, True]) == [0, 1]
data = [2, 2, 1]
out = unique_in_order(data)
assert data == [2, 2, 1] and out == [2, 1] and out is not data
state = [3]


def rnd(m):
    state[0] = (state[0] * 7919 + 13) % 1000003
    return state[0] % m


for _ in range(300):
    vals = [rnd(6) for _ in range(rnd(12))]
    expected = []
    for v in vals:
        if v not in expected:
            expected.append(v)
    assert unique_in_order(vals) == expected, vals
big = [rnd(50000) for _ in range(100000)]
got = unique_in_order(big)
assert len(got) == len(set(big)) and got[:5] == list(dict.fromkeys(big))[:5] and got == list(dict.fromkeys(big))''',
    solution=r'''def unique_in_order(items):
    seen = set()
    result = []
    for item in items:
        if item not in seen:
            seen.add(item)
            result.append(item)
    return result''',
    explanation=r'''Two collections, two jobs. The set `seen` answers "have I met this value?" in constant time, so 100,000 items take 100,000 quick checks. The list `result` keeps the order. Asking `item not in result` instead would scan the list every time, which is 5 billion looks for 100,000 distinct items.

`list(dict.fromkeys(items))` does the same in one line, because a dict keeps keys in the order they were added.''',
    hints=[
        r'''You need to know quickly whether a value was already met. Which collection answers `in` fastest?''',
        r'''Keep a second, ordinary list for the answer, and add an item to it only the first time.''',
        r'''Test `item not in seen`, then add to both `seen` and the answer.''',
    ],
),
P(
    slug='rotate-a-list', title='Rotate a List', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Rotate a list to the left by k places with two slices, for any k including zero, negative and larger than the list.',
    related=[
        {'slug': 'keep-first-appearance', 'why': 'Another list job that returns a new list.'},
        {'slug': 'second-largest-distinct', 'why': 'Another list job that must leave the original alone.'},
    ],
    statement=r'''Write `rotate_left(items, k)` which returns a **new** list with the items moved `k` places to the left, so that the first `k` items go round to the end.

- `k` can be zero, **larger than the list**, or **negative** (a negative `k` rotates to the right).
- An empty list stays empty.
- Do not change the list you were given.

**Examples**

```python
rotate_left([1, 2, 3, 4, 5], 1)     # [2, 3, 4, 5, 1]
rotate_left([1, 2, 3, 4, 5], 7)     # [3, 4, 5, 1, 2]
rotate_left([1, 2, 3, 4, 5], -1)    # [5, 1, 2, 3, 4]
```''',
    starter=r'''def rotate_left(items, k):
    """Return items rotated k places to the left."""
    ...''',
    tests=r'''assert rotate_left([1, 2, 3, 4, 5], 1) == [2, 3, 4, 5, 1]
assert rotate_left([1, 2, 3, 4, 5], 7) == [3, 4, 5, 1, 2]
assert rotate_left([1, 2, 3, 4, 5], -1) == [5, 1, 2, 3, 4]
assert rotate_left([1, 2, 3, 4, 5], 0) == [1, 2, 3, 4, 5]
assert rotate_left([1, 2, 3, 4, 5], 5) == [1, 2, 3, 4, 5]
assert rotate_left([1, 2, 3, 4, 5], -6) == [5, 1, 2, 3, 4]
assert rotate_left([], 3) == []
assert rotate_left([9], 100) == [9]
assert rotate_left(["a", "b"], 1) == ["b", "a"]
data = [1, 2, 3]
out = rotate_left(data, 1)
assert data == [1, 2, 3] and out is not data
assert rotate_left(data, 0) is not data
for n in range(0, 7):
    for k in range(-15, 16):
        items = list(range(n))
        expected = items[:]
        for _ in range(k % n if n else 0):
            expected.append(expected.pop(0))
        assert rotate_left(items, k) == expected, (n, k)
big = list(range(100000))
assert rotate_left(big, 99999) == [99999] + list(range(99999))''',
    solution=r'''def rotate_left(items, k):
    if not items:
        return []
    k = k % len(items)
    return items[k:] + items[:k]''',
    explanation=r'''Slice at position `k`: `items[k:]` is everything from `k` on, which now comes first, and `items[:k]` is the first `k` items, which go to the end. Both slices are new lists and `+` joins them into a third, so the list you were given is not touched.

The remainder `k % len(items)` brings any `k` into the range `0` to `len - 1`: 7 on five items is 2, and -1 is 4 (Python's `%` is never negative when the divisor is positive). An empty list has no `len` to divide by, so it is answered first.''',
    hints=[
        r'''Two slices put back together in the other order do the job: where do you cut?''',
        r'''`k` may be bigger than the list, or negative. Which operator brings it back into `0 .. len - 1`?''',
        r'''Do not divide by `len(items)` when the list is empty.''',
    ],
),
]
