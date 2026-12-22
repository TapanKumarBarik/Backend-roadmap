# LLD 27.5 (Iterators, generators and yield): a lazy sliding window, an iterable that can be looped over twice, and a lazy merge of sorted streams.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-05-iterators-generators.py
LECTURE = 'lld/27-python-interview/05-iterators-generators-and-yield/README.md'

PROBLEMS = [
P(
    slug='py-sliding-windows', title='Sliding Windows Over Any Iterable, Lazily', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a generator that yields fixed-size windows from a stream without loading it, and reports a bad size at the call, not at the first next().',
    related=[
        {'slug': 'python-generators-and-iterators', 'why': 'Another lazy batching generator.'},
        {'slug': 'paginated-iterator', 'why': 'Fetching only what is needed, when needed.'},
    ],
    statement=r'''Write `windows(iterable, size, step=1)`.

- It yields `tuple`s of `size` consecutive items, moving forward `step` items each time. A last window that would be shorter than `size` is **not** yielded.
- It works on any iterable (a list, a string, a generator, an endless stream) and must be **lazy**: it never turns the whole input into a list, and after the first window has been requested it has read exactly `size` items.
- `size` and `step` must be integers of at least 1 (not `bool`); otherwise raise `ValueError` **when `windows(...)` is called**, not when the first value is requested.
- `step` larger than `size` skips items between windows.

**Examples**

```python
list(windows([1, 2, 3, 4], 2))        # [(1, 2), (2, 3), (3, 4)]
list(windows("abcdefg", 3, 2))        # [('a', 'b', 'c'), ('c', 'd', 'e'), ('e', 'f', 'g')]
```''',
    starter=r'''from collections import deque
from itertools import islice


def windows(iterable, size, step=1):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert list(windows([1, 2, 3, 4], 2)) == [(1, 2), (2, 3), (3, 4)]
assert list(windows("abcdefg", 3, 2)) == [("a", "b", "c"), ("c", "d", "e"), ("e", "f", "g")]
assert list(windows([1, 2, 3, 4, 5, 6, 7], 2, 3)) == [(1, 2), (4, 5)]
assert list(windows([1, 2, 3, 4, 5, 6, 7, 8], 2, 3)) == [(1, 2), (4, 5), (7, 8)]
assert list(windows([1, 2, 3], 3)) == [(1, 2, 3)] and list(windows([1, 2], 3)) == [] and list(windows([], 1)) == []
assert list(windows([1, 2, 3], 1)) == [(1,), (2,), (3,)] and list(windows(range(5), 5, 5)) == [(0, 1, 2, 3, 4)]
assert list(windows(iter([1, 2, 3, 4, 5]), 2, 2)) == [(1, 2), (3, 4)]
assert list(windows([1, 2, 3, 4], 2)) == list(windows((1, 2, 3, 4), 2))
assert all(type(w) is tuple for w in windows([1, 2, 3], 2))
read = []

def stream():
    n = 0
    while True:
        read.append(n)
        yield n
        n += 1

w = windows(stream(), 3)
assert read == []
assert next(w) == (0, 1, 2) and read == [0, 1, 2]
assert next(w) == (1, 2, 3) and read == [0, 1, 2, 3]
del read[:]
w2 = windows(stream(), 2, 5)
assert next(w2) == (0, 1) and read == [0, 1]
assert next(w2) == (5, 6) and read == [0, 1, 2, 3, 4, 5, 6]
del read[:]
w3 = windows(stream(), 3, 2)
assert next(w3) == (0, 1, 2) and next(w3) == (2, 3, 4) and read == [0, 1, 2, 3, 4]
source = [1, 2, 3, 4]
w4 = windows(source, 2)
source.append(5)
assert list(w4) == [(1, 2), (2, 3), (3, 4), (4, 5)]
for bad in (0, -1, 1.5, "2", None, True):
    assert raises(ValueError, windows, [1, 2], bad), bad
for bad in (0, -1, 1.5, "2", None, False):
    assert raises(ValueError, windows, [1, 2], 1, bad), bad
w5 = windows([1, 2, 3], 2)
assert iter(w5) is w5 and next(w5) == (1, 2) and list(w5) == [(2, 3)] and list(w5) == []''',
    solution=r'''from collections import deque
from itertools import islice


def _valid(n):
    return type(n) is int and n >= 1


def windows(iterable, size, step=1):
    if not _valid(size) or not _valid(step):
        raise ValueError("size and step must be integers of at least 1")
    return _windows(iterable, size, step)


def _windows(iterable, size, step):
    it = iter(iterable)
    window = deque(islice(it, size), maxlen=size)
    if len(window) < size:
        return
    while True:
        yield tuple(window)
        fresh = list(islice(it, step))
        if len(fresh) < step:
            return
        window.extend(fresh)''',
    explanation=r'''A generator function does not run when you call it, so a check written inside it would fire at the first `next()`. The public `windows` therefore validates and **returns** the generator made by a second function: that is the standard way to get "errors at the call".

The window is built from `islice(it, size)`, which reads exactly `size` items and no more. After a `yield`, the generator is frozen; the next `step` items are read only when the caller asks for the next window, which is the lazy behaviour the test with the endless stream checks.''',
    hints=[
        r'''Split in two: a normal function that validates and returns a generator from a helper.''',
        r'''Use `itertools.islice(it, n)` to read exactly `n` items from an iterator.''',
        r'''Keep the window in a `deque(maxlen=size)` and extend it by `step` new items each time; a `deque(maxlen=size)` also handles a larger `step`: extending it by `step` items keeps only the last `size`.''',
    ],
),
P(
    slug='py-reusable-countdown', title='An Iterable You Can Loop Over Twice', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Separate the iterable (Countdown) from its iterator, so two loops and nested loops do not interfere with each other.',
    related=[
        {'slug': 'lld-tree-iterator', 'why': 'Another class that hands out an iterator.'},
        {'slug': 'paginated-iterator', 'why': 'An iterator that does work only when asked.'},
    ],
    statement=r'''Write the classes `Countdown` and `CountdownIterator`.

`Countdown(start, step=1)` is an **iterable** (a container you can loop over again and again):

- looping over it gives `start`, `start - step`, ... while the value is **greater than 0**. `Countdown(5, 2)` gives `5, 3, 1`;
- `start` must be an `int` of at least 0 and `step` an `int` of at least 1 (not `bool`), else `ValueError`;
- `iter(c)` returns a **new** `CountdownIterator` every time; `Countdown` itself has **no** `__next__`, so `next(c)` raises `TypeError`;
- `len(c)` is the number of values; `reversed(c)` gives the same values in increasing order.

`CountdownIterator` is the **iterator**:

- `iter(it)` returns `it` itself; `next(it)` returns the next value and raises `StopIteration` at the end, and it **stays** finished after that;
- `operator.length_hint(it)` is the number of values still to come (implement `__length_hint__`).

**Example**

```python
c = Countdown(3)
list(c), list(c)    # ([3, 2, 1], [3, 2, 1])
```''',
    starter=r'''class CountdownIterator:
    def __init__(self, start, step):
        ...


class Countdown:
    def __init__(self, start, step=1):
        ...''',
    tests=r'''import operator

def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

c = Countdown(3)
assert list(c) == [3, 2, 1] and list(c) == [3, 2, 1]
assert list(Countdown(5, 2)) == [5, 3, 1] and list(Countdown(6, 2)) == [6, 4, 2] and list(Countdown(0)) == [] and list(Countdown(1, 5)) == [1]
assert len(Countdown(5, 2)) == 3 and len(Countdown(6, 2)) == 3 and len(Countdown(0)) == 0 and len(Countdown(7)) == 7 and len(Countdown(1, 5)) == 1
assert list(reversed(Countdown(5, 2))) == [1, 3, 5] and list(reversed(Countdown(3))) == [1, 2, 3] and list(reversed(Countdown(0))) == []
i1, i2 = iter(c), iter(c)
assert i1 is not i2 and isinstance(i1, CountdownIterator)
assert next(i1) == 3 and next(i1) == 2 and next(i2) == 3
assert list(i1) == [1] and list(i2) == [2, 1]
assert raises(TypeError, next, c) and not hasattr(c, "__next__")
pairs = [(a, b) for a in Countdown(2) for b in Countdown(2)]
assert pairs == [(2, 2), (2, 1), (1, 2), (1, 1)]
it = iter(Countdown(2))
assert iter(it) is it and next(it) == 2 and next(it) == 1
assert raises(StopIteration, next, it) and raises(StopIteration, next, it) and list(it) == []
it2 = iter(Countdown(5, 2))
assert operator.length_hint(it2) == 3
next(it2)
assert operator.length_hint(it2) == 2
list(it2)
assert operator.length_hint(it2) == 0
assert operator.length_hint(iter(Countdown(0))) == 0
assert sum(Countdown(4)) == 10 and max(Countdown(4)) == 4 and sorted(Countdown(3)) == [1, 2, 3] and 2 in Countdown(3) and 5 not in Countdown(3)
for bad in (-1, 1.5, "3", None, True):
    assert raises(ValueError, Countdown, bad), bad
for bad in (0, -1, 1.5, "1", None, True):
    assert raises(ValueError, Countdown, 3, bad), bad
big = Countdown(10)
walker = iter(big)
next(walker)
assert list(big) == list(range(10, 0, -1)) and next(walker) == 9''',
    solution=r'''class CountdownIterator:
    def __init__(self, start, step):
        self._next = start
        self._step = step

    def __iter__(self):
        return self

    def __next__(self):
        if self._next <= 0:
            raise StopIteration
        value = self._next
        self._next -= self._step
        return value

    def __length_hint__(self):
        if self._next <= 0:
            return 0
        return (self._next - 1) // self._step + 1


class Countdown:
    def __init__(self, start, step=1):
        if type(start) is not int or start < 0:
            raise ValueError("start must be an int of at least 0")
        if type(step) is not int or step < 1:
            raise ValueError("step must be an int of at least 1")
        self._start = start
        self._step = step

    def __iter__(self):
        return CountdownIterator(self._start, self._step)

    def __len__(self):
        return CountdownIterator(self._start, self._step).__length_hint__()

    def __reversed__(self):
        return iter(list(self)[::-1])''',
    explanation=r'''The rule behind every "why does my second loop print nothing" question: an **iterator** remembers a position and is used up, an **iterable** only knows how to make a fresh iterator. `Countdown` keeps only `start` and `step` (no position), so every `iter(c)` begins again and nested loops each get their own walker.

The iterator returns itself from `__iter__` so that it also works in `for` loops and `list(...)`, and it stays finished because `_next` never goes back above 0. `__length_hint__` lets `list()` and friends allocate once, and is what `operator.length_hint` reads.''',
    hints=[
        r'''Put the position in `CountdownIterator`, not in `Countdown`.''',
        r'''`Countdown.__iter__` must create a new `CountdownIterator` each time.''',
        r'''Number of values left: `(next - 1) // step + 1` while `next` is positive.''',
    ],
),
P(
    slug='py-merge-sorted-streams', title='Merge Sorted Streams Lazily and Stably', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Merge any number of already-sorted iterables, even endless ones, reading each source only when its next value is needed.',
    related=[
        {'slug': 'python-generators-and-iterators', 'why': 'Lazy processing of a stream.'},
        {'slug': 'lld-tree-iterator', 'why': 'Another iterator with a stack of state.'},
    ],
    statement=r'''Write `merge_sorted(*iterables, key=None)`, a generator that merges inputs that are each already sorted into one sorted stream (like `heapq.merge`, but written by you).

- When two values compare equal (by `key`, or by value when `key` is `None`), the one from the **earlier argument** comes first (stable).
- It is lazy: at the start it reads **one** item from each source, and afterwards it reads the next item of a source only after the previous item of that source has been yielded. So after the first result, every source has been read exactly once.
- Sources may be endless; empty sources are fine; no sources gives nothing.
- `key` is called once for each item.
- Use `heapq`. Do not compare the values themselves when the keys tie (they may not be comparable).

**Examples**

```python
list(merge_sorted([1, 4, 7], [2, 5], [3, 6]))     # [1, 2, 3, 4, 5, 6, 7]
list(merge_sorted(["bb", "dd"], ["aa", "cc"], key=len))   # ['bb', 'dd', 'aa', 'cc']
```''',
    starter=r'''import heapq


def merge_sorted(*iterables, key=None):
    ...''',
    tests=r'''from itertools import count, islice

assert list(merge_sorted([1, 4, 7], [2, 5], [3, 6])) == [1, 2, 3, 4, 5, 6, 7]
assert list(merge_sorted()) == [] and list(merge_sorted([])) == [] and list(merge_sorted([], [])) == []
assert list(merge_sorted([1, 2], [])) == [1, 2] and list(merge_sorted([], [3])) == [3]
assert list(merge_sorted([1, 1, 2], [1, 3])) == [1, 1, 1, 2, 3]
assert list(merge_sorted(["bb", "dd"], ["aa", "cc"], key=len)) == ["bb", "dd", "aa", "cc"]
assert list(merge_sorted(["b", "aa"], ["d", "cc"], key=len)) == ["b", "d", "aa", "cc"] and list(merge_sorted(["x"], ["y"], ["z"], key=len)) == ["x", "y", "z"]
assert list(merge_sorted([3, 2, 1], [6, 5], key=lambda n: -n)) == [6, 5, 3, 2, 1]
a = [(1, "a1"), (2, "a2")]
b = [(1, "b1"), (2, "b2")]
c = [(1, "c1")]
first = lambda p: p[0]
assert [v for _, v in merge_sorted(a, b, c, key=first)] == ["a1", "b1", "c1", "a2", "b2"]
assert [v for _, v in merge_sorted(c, b, a, key=first)] == ["c1", "b1", "a1", "b2", "a2"]
class Opaque:
    def __init__(self, k, tag):
        self.k, self.tag = k, tag
objs = list(merge_sorted([Opaque(1, "x"), Opaque(2, "x")], [Opaque(1, "y")], key=lambda o: o.k))
assert [(o.k, o.tag) for o in objs] == [(1, "x"), (1, "y"), (2, "x")]
assert list(islice(merge_sorted(count(0, 2), count(1, 2)), 6)) == [0, 1, 2, 3, 4, 5]
assert list(islice(merge_sorted(count(0, 3), [1, 2], count(5, 5)), 7)) == [0, 1, 2, 3, 5, 6, 9]
assert list(merge_sorted(iter([1, 3]), (2, 4), range(5, 7))) == [1, 2, 3, 4, 5, 6]
reads = [[], []]

def tracked(i, values):
    for v in values:
        reads[i].append(v)
        yield v

g = merge_sorted(tracked(0, [1, 3, 5]), tracked(1, [2, 4]))
assert reads == [[], []]
assert next(g) == 1 and reads == [[1], [2]]
assert next(g) == 2 and reads == [[1, 3], [2]]
assert next(g) == 3 and reads == [[1, 3], [2, 4]]
assert list(g) == [4, 5] and reads == [[1, 3, 5], [2, 4]]
calls = []

def spy(n):
    calls.append(n)
    return n

assert list(merge_sorted([1, 3], [2, 4], key=spy)) == [1, 2, 3, 4] and sorted(calls) == [1, 2, 3, 4]
m = merge_sorted([1], tracked(1, [2]), [3])
assert next(m) == 1 and next(m) == 2 and list(m) == [3]''',
    solution=r'''import heapq


def merge_sorted(*iterables, key=None):
    heap = []
    for index, source in enumerate(iterables):
        it = iter(source)
        for item in it:
            heap.append((key(item) if key else item, index, item, it))
            break
    heapq.heapify(heap)
    while heap:
        k, index, item, it = heap[0]
        yield item
        for nxt in it:
            heapq.heapreplace(heap, (key(nxt) if key else nxt, index, nxt, it))
            break
        else:
            heapq.heappop(heap)''',
    explanation=r'''The heap holds one entry per live source: `(sort key, argument index, item, iterator)`. The **index** is the tie-breaker, and it comes before the item and the iterator in the tuple, so two equal keys are decided by which argument came first and Python never has to compare the items (or the iterators) themselves. That one detail gives both stability and the ability to merge objects that cannot be compared.

The laziness comes from the order of operations inside the loop: the winning item is yielded **first**, and only when the caller asks for another result do we read the next item from that same source (`heapreplace` swaps it in one step). This is the generator behaviour the lecture describes: the function is frozen at `yield` and does no work until resumed.''',
    hints=[
        r'''Keep a heap of `(key, source index, item, iterator)`; the index breaks ties.''',
        r'''Read one item from each source before the loop, then `yield` the smallest.''',
        r'''After the `yield`, pull the next item of that source with `heapq.heapreplace`, or `heappop` when it is exhausted.''',
    ],
),
]
