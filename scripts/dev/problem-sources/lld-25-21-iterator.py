# LLD 25.21 (Iterator): a re-iterable arithmetic span that never builds a list, a peekable wrapper that remembers one item, and a lazy flatten that validates at the call.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-21-iterator.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/21-iterator/README.md'

PROBLEMS = [
P(
    slug='iterator-span-reiterable', title='Iterator: A Span You Can Loop Over Again and Again', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write an iterable (not an iterator) for an arithmetic sequence: every loop starts fresh, and length, membership and indexing use arithmetic instead of a list.',
    related=[
        {'slug': 'python-generators-and-iterators', 'why': 'Generators and iterators in plain Python.'},
        {'slug': 'lld-tree-iterator', 'why': 'Another iterable that never builds the whole list.'},
    ],
    statement=r'''Write `Span(start, stop, step=1)`: the numbers `start, start + step, ...` that stay before `stop` (after it, if `step` is negative). Like `range`, the `stop` itself is excluded.

- `start`, `stop` and `step` must be `int` (not `bool`) and `step` must not be 0, else `ValueError`.
- **Iterable, not iterator:** `iter(span)` returns a **new** iterator each time, so two loops over the same span, or two loops running at once, each see every number. A span is not consumed by looping.
- `len(span)`, `x in span` (an `int` that is in the sequence; anything else is `False`), `span[i]` and `reversed(span)` must **not** build a list: they use arithmetic, so `Span(0, 10**15, 3)` is instant.
- `span[i]` takes an `int` index (a negative one counts from the end); out of range raises `IndexError`, a non-int (slices included) raises `TypeError`.

**Examples**

```python
s = Span(10, 0, -3)
list(s)           # [10, 7, 4, 1]
len(s), 4 in s    # (4, True)
s[-1]             # 1
list(reversed(s)) # [1, 4, 7, 10]
```''',
    starter=r'''class Span:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

s = Span(10, 0, -3)
assert list(s) == [10, 7, 4, 1] and list(s) == [10, 7, 4, 1]
assert len(s) == 4 and 4 in s and 7 in s and 10 in s and 1 in s
assert 0 not in s and 5 not in s and 13 not in s and -2 not in s and 11 not in s
assert [s[0], s[1], s[3], s[-1], s[-4]] == [10, 7, 1, 1, 10]
assert list(reversed(s)) == [1, 4, 7, 10]
up = Span(2, 11, 3)
assert list(up) == [2, 5, 8] and len(up) == 3 and 8 in up and 11 not in up and 11 - 3 in up and 3 not in up
assert list(reversed(up)) == [8, 5, 2]
assert list(Span(0, 5)) == [0, 1, 2, 3, 4] and len(Span(0, 5)) == 5
assert list(Span(5, 0)) == [] and len(Span(5, 0)) == 0 and 5 not in Span(5, 0) and list(reversed(Span(5, 0))) == []
assert list(Span(0, 5, -1)) == [] and len(Span(0, 5, -1)) == 0 and 0 not in Span(0, 5, -1) and list(reversed(Span(0, 5, -2))) == []
assert list(Span(3, 3)) == [] and len(Span(3, 3)) == 0
assert list(Span(0, 10, 10)) == [0] and list(Span(0, 11, 10)) == [0, 10] and len(Span(0, 10, 10)) == 1
assert list(Span(0, 9, 3)) == [0, 3, 6] and len(Span(0, 9, 3)) == 3 and 9 not in Span(0, 9, 3)
assert list(Span(-3, 4, 2)) == [-3, -1, 1, 3] and len(Span(-3, 4, 2)) == 4 and -1 in Span(-3, 4, 2)
assert list(Span(0, -9, -3)) == [0, -3, -6] and -9 not in Span(0, -9, -3) and len(Span(0, -9, -3)) == 3
assert list(Span(0, -1, -5)) == [0] and len(Span(0, -1, -5)) == 1
big = Span(0, 10**15, 3)
assert len(big) == 333333333333334 and 3 * 10**14 in big and 3 * 10**14 + 1 not in big and big[10**14] == 3 * 10**14
assert big[-1] == 10**15 - 1 and next(reversed(big)) == 10**15 - 1
down = Span(10**15, 0, -7)
assert len(down) == 142857142857143 and down[1] == 10**15 - 7 and (10**15 - 7 * 5) in down and (10**15 - 6) not in down
sp = Span(0, 4)
first, second = iter(sp), iter(sp)
assert first is not second and next(first) == 0 and next(first) == 1 and next(second) == 0 and next(first) == 2
assert [(a, b) for a in sp for b in sp][:5] == [(0, 0), (0, 1), (0, 2), (0, 3), (1, 0)] and len([(a, b) for a in sp for b in sp]) == 16
assert iter(sp) is not iter(sp)
assert 2.0 not in sp and "1" not in sp and None not in sp and True not in Span(5, 9)
for i in (4, -5, 100, -100):
    assert raises(IndexError, sp.__getitem__, i), i
for i in (1.0, "0", None, slice(0, 2)):
    assert raises(TypeError, sp.__getitem__, i), i
for args in ((0, 5, 0), (0.5, 3), (0, 3.0), (0, 3, 1.0), ("0", 3), (None, 3), (True, 3), (0, True), (0, 3, True), (0, 3, None)):
    assert raises(ValueError, Span, *args), args''',
    solution=r'''def _is_int(value):
    return isinstance(value, int) and not isinstance(value, bool)


class Span:
    def __init__(self, start, stop, step=1):
        if not (_is_int(start) and _is_int(stop) and _is_int(step)) or step == 0:
            raise ValueError("start, stop and step must be ints and step cannot be 0")
        self._start = start
        self._stop = stop
        self._step = step
        if step > 0:
            self._len = max(0, (stop - start + step - 1) // step)
        else:
            self._len = max(0, (start - stop - step - 1) // -step)

    def __len__(self):
        return self._len

    def __iter__(self):
        for k in range(self._len):
            yield self._start + k * self._step

    def __reversed__(self):
        for k in range(self._len - 1, -1, -1):
            yield self._start + k * self._step

    def __contains__(self, value):
        if not _is_int(value):
            return False
        offset = value - self._start
        if offset % self._step != 0:
            return False
        return 0 <= offset // self._step < self._len

    def __getitem__(self, index):
        if not _is_int(index):
            raise TypeError("index must be an int")
        if index < 0:
            index += self._len
        if not 0 <= index < self._len:
            raise IndexError("span index out of range")
        return self._start + index * self._step''',
    explanation=r'''Python separates two roles. An **iterable** (`__iter__`) can hand out an iterator whenever it is asked; an **iterator** (`__next__`) is one walk that is used up. `Span` is the iterable, so `__iter__` is a generator function: every call creates a fresh walk, which is why nested loops over the same span give all 16 pairs. If `Span` returned `self` from `__iter__`, the inner loop would eat the outer loop's numbers.

The other methods show that an iterator-based collection need not store its items: the length comes from one integer division, membership from a modulo and a range test, and indexing from `start + i * step`. The `range(self._len)` inside the generator is lazy as well, so nothing is built even for 10**15 numbers.''',
    hints=[
        r'''For a positive step the length is `ceil((stop - start) / step)`, never below 0; do the negative step by flipping the sign.''',
        r'''Make `__iter__` a generator function with `yield`, so every call starts a new walk.''',
        r'''`value` is in the span if `(value - start)` divides by `step` and the quotient is between 0 and `len - 1`.''',
    ],
),
P(
    slug='iterator-peekable', title='Iterator: Look at the Next Item Without Taking It', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Wrap any iterable so you can peek at the next item, ask whether there is one, and still read it exactly once.',
    related=[
        {'slug': 'python-generators-and-iterators', 'why': 'The protocol this wraps.'},
        {'slug': 'paginated-iterator', 'why': 'Another iterator that pulls only what it needs.'},
    ],
    statement=r'''Write `Peekable(iterable)`.

- It is an **iterator**: `iter(p) is p`, and `next(p)` returns items in order, then raises `StopIteration` for good.
- `peek()` returns the next item **without consuming it**: calling it again, or `next(p)`, gives the same item. If there is no next item, `peek()` raises `StopIteration`; `peek(default)` returns `default` instead.
- `has_next()` returns `True` or `False`.
- The source is **lazy**: creating the wrapper reads nothing, `peek` and `has_next` read at most one item from the source, and each item is read from the source exactly once.
- Once the source has run out the wrapper stays finished, even if the source could produce more.
- A non-iterable argument raises `TypeError` when the wrapper is created.

**Examples**

```python
p = Peekable([1, 2])
p.peek()      # 1
next(p)       # 1
p.peek(None)  # 2
next(p)       # 2
p.peek(None)  # None
```''',
    starter=r'''class Peekable:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

p = Peekable([1, 2])
assert iter(p) is p
assert p.peek() == 1 and p.peek() == 1 and next(p) == 1 and p.peek(None) == 2 and next(p) == 2
assert p.peek(None) is None and p.peek("d") == "d" and p.has_next() is False
assert raises(StopIteration, p.peek) and raises(StopIteration, next, p)
assert list(Peekable("abc")) == ["a", "b", "c"] and list(Peekable([])) == []
assert Peekable([]).peek(0) == 0 and Peekable([]).has_next() is False
q = Peekable([None, 0, ""])
assert q.has_next() is True and q.peek() is None and q.peek(5) is None and next(q) is None
assert q.peek(5) == 0 and next(q) == 0 and next(q) == "" and q.has_next() is False

pulled = []
def source():
    for i in range(4):
        pulled.append(i)
        yield i

r = Peekable(source())
assert pulled == []
assert r.has_next() is True and pulled == [0]
assert r.peek() == 0 and r.peek() == 0 and r.has_next() is True and pulled == [0]
assert next(r) == 0 and pulled == [0]
assert next(r) == 1 and pulled == [0, 1]
assert r.peek() == 2 and pulled == [0, 1, 2]
assert next(r) == 2 and next(r) == 3 and pulled == [0, 1, 2, 3]
assert r.has_next() is False and raises(StopIteration, next, r)

s = Peekable(source())
pulled.clear()
assert [x for x in s] == [0, 1, 2, 3] and pulled == [0, 1, 2, 3]

class Refill:
    def __init__(self):
        self.batch = [1]
    def __iter__(self):
        return self
    def __next__(self):
        if self.batch:
            return self.batch.pop()
        raise StopIteration

src = Refill()
t = Peekable(src)
assert next(t) == 1 and t.has_next() is False
src.batch.append(2)
assert t.has_next() is False and t.peek("done") == "done" and raises(StopIteration, next, t)

u = Peekable(iter([10, 20, 30]))
seen = []
while u.has_next():
    if u.peek() == 20:
        seen.append("skip")
        next(u)
        continue
    seen.append(next(u))
assert seen == [10, "skip", 30]
for bad in (5, None, 3.5):
    assert raises(TypeError, Peekable, bad), bad''',
    solution=r'''_MISSING = object()


class Peekable:
    def __init__(self, iterable):
        self._source = iter(iterable)
        self._buffer = _MISSING
        self._done = False

    def __iter__(self):
        return self

    def _fill(self):
        if self._buffer is _MISSING and not self._done:
            try:
                self._buffer = next(self._source)
            except StopIteration:
                self._done = True

    def peek(self, default=_MISSING):
        self._fill()
        if self._buffer is _MISSING:
            if default is _MISSING:
                raise StopIteration
            return default
        return self._buffer

    def has_next(self):
        self._fill()
        return self._buffer is not _MISSING

    def __next__(self):
        self._fill()
        if self._buffer is _MISSING:
            raise StopIteration
        item = self._buffer
        self._buffer = _MISSING
        return item''',
    explanation=r'''A tokenizer or a merge needs to look one item ahead, but an iterator can only move forward. The wrapper keeps **one** item in a buffer: `peek` and `has_next` fill it if empty, `next` empties it. Everything else (laziness, each item read once) follows from "fill only when empty".

Two details are the usual traps. A buffer that uses `None` as "empty" breaks on a source that really contains `None` (the `q` test), so the code uses a private `_MISSING` object. And after the source raised `StopIteration` once, the wrapper records `_done`, so a source that wrongly starts producing again does not bring the wrapper back to life.''',
    hints=[
        r'''Use one private sentinel object for "nothing buffered", not `None`.''',
        r'''Write a `_fill` helper that reads from the source only if the buffer is empty and the source is not done.''',
        r'''`peek` and `has_next` call `_fill` but never empty the buffer.''',
    ],
),
P(
    slug='iterator-lazy-flatten', title='Iterator: Flatten Nested Data Lazily', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Walk nested lists one leaf at a time, keep strings whole, stop at a depth, and report bad arguments at the call instead of at the first next().',
    related=[
        {'slug': 'lld-tree-iterator', 'why': 'Walking a nested structure one node at a time.'},
        {'slug': 'file-tree-composite', 'why': 'A nested structure worth iterating.'},
    ],
    statement=r'''Write `flatten(nested, depth=None)` that returns an **iterator** over the leaves of a nested structure.

- A **container** is any iterable that is not a `str` or `bytes` (lists, tuples, sets, generators, ...). Everything else, strings included, is a **leaf**.
- `depth` is how many levels are opened: `None` opens all of them; `0` opens none, so the top-level items come back unchanged; `1` opens the top-level containers only; and so on.
- It must be **lazy**: it pulls one item from the source only when the caller asks for the next leaf, and it never builds a list of everything.
- It must **validate at the call**, not at the first `next`: `nested` that is not a container raises `TypeError`; `depth` that is neither `None` nor an `int` (not `bool`) at least 0 raises `ValueError`.

**Examples**

```python
list(flatten([1, [2, [3, "ab"]], (4,)]))    # [1, 2, 3, 'ab', 4]
list(flatten([1, [2, [3]]], depth=1))       # [1, 2, [3]]
```''',
    starter=r'''def flatten(nested, depth=None):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert list(flatten([1, [2, [3, "ab"]], (4,)])) == [1, 2, 3, "ab", 4]
assert list(flatten([1, [2, [3]]], depth=1)) == [1, 2, [3]]
assert list(flatten([1, [2, [3]]], depth=0)) == [1, [2, [3]]]
assert list(flatten([1, [2, [3]]], depth=2)) == [1, 2, 3]
assert list(flatten([1, [2, [3]]], depth=50)) == [1, 2, 3]
assert list(flatten([])) == [] and list(flatten([[], [[]], ()])) == []
assert list(flatten(["abc", [b"xy", "d"]])) == ["abc", b"xy", "d"]
assert list(flatten([[1, 2], [3, [4, 5]]], 1)) == [1, 2, 3, [4, 5]]
assert list(flatten(((1, 2), (3,)))) == [1, 2, 3]
assert list(flatten([{"k": 1}, [{"a": [1]}]])) == ["k", "a"]
assert list(flatten([1, (x * x for x in range(3)), [iter([7, 8])]])) == [1, 0, 1, 4, 7, 8]
assert sorted(flatten([{3}, [{1, 2}]])) == [1, 2, 3]
assert list(flatten([None, [None, 0], False])) == [None, None, 0, False]
assert list(flatten([[[[[1]]]]], depth=3)) == [[1]]
deep = [1]
for _ in range(200):
    deep = [deep]
assert list(flatten(deep)) == [1]

pulled = []
def source():
    for item in (1, [2, 3], 4, [5]):
        pulled.append(item)
        yield item

it = flatten(source())
assert iter(it) is it
assert pulled == []
assert next(it) == 1 and pulled == [1]
assert next(it) == 2 and pulled == [1, [2, 3]]
assert next(it) == 3 and pulled == [1, [2, 3]]
assert next(it) == 4 and pulled == [1, [2, 3], 4]
assert next(it) == 5 and pulled == [1, [2, 3], 4, [5]]
assert raises(StopIteration, next, it)

inner_pulled = []
def inner():
    for i in range(1000):
        inner_pulled.append(i)
        yield i
first = next(flatten([inner(), 9]))
assert first == 0 and inner_pulled == [0]
assert list(zip(range(3), flatten([inner()]))) == [(0, 0), (1, 1), (2, 2)] and len(inner_pulled) <= 5

limited = flatten(source(), depth=0)
pulled.clear()
assert next(limited) == 1 and next(limited) == [2, 3] and pulled == [1, [2, 3]]

for bad in (5, None, 3.5, object()):
    assert raises(TypeError, flatten, bad), bad
for bad in (-1, 1.0, "1", True, False, [1]):
    assert raises(ValueError, flatten, [1, [2]], bad), bad
assert raises(TypeError, flatten, "abc") and raises(TypeError, flatten, b"ab")
assert list(flatten([1], None)) == [1] and list(flatten([[1]], 0)) == [[1]]''',
    solution=r'''def _is_container(item):
    return not isinstance(item, (str, bytes)) and hasattr(item, "__iter__")


def _walk(items, depth):
    for item in items:
        if depth != 0 and _is_container(item):
            yield from _walk(item, None if depth is None else depth - 1)
        else:
            yield item


def flatten(nested, depth=None):
    if depth is not None and (type(depth) is not int or depth < 0):
        raise ValueError("depth must be None or an int that is 0 or more")
    if not _is_container(nested):
        raise TypeError("nested must be a container")
    return _walk(nested, depth)''',
    explanation=r'''Two functions are needed because of one Python rule: a function with `yield` in it is a generator, and its body (including argument checks) does not run until the first `next`. `flatten` is therefore an ordinary function that checks its arguments **now** and then returns `_walk(...)`, the generator. That is the difference between an error at the line that made the mistake and an error some loops later.

The generator itself is the iterator pattern in its shortest form: `yield from` hands the work of an inner container to a recursive walk and the caller still receives one leaf at a time. A string must be treated as a leaf explicitly, because a string is an iterable of one-character strings and would otherwise recurse for ever.''',
    hints=[
        r'''Do the checks in a plain function and `return` a generator from a second function.''',
        r'''Treat `str` and `bytes` as leaves before looking for `__iter__`.''',
        r'''Pass `None if depth is None else depth - 1` into the recursive call and stop opening containers when `depth == 0`.''',
    ],
),
]
