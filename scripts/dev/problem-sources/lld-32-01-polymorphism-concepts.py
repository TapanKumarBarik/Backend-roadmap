# LLD 32.1 (Polymorphism Concepts and Code): an immutable vector that works with operators, a range-like sequence that works with the built-ins, and a checker for isinstance ladders.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-32-01-polymorphism-concepts.py
LECTURE = 'lld/32-oop-pillar-4-polymorphism/01-polymorphism-concepts-and-code/README.md'

PROBLEMS = [
P(
    slug='polymorphism-vector-operators', title='Polymorphism: A Vector That Works With + and *', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write an immutable Vector2 whose operators, abs(), ==, iteration and sorting behave like the built-in numbers, and refuse what does not make sense.',
    related=[
        {'slug': 'oop-money-operators', 'why': 'The same idea for money.'},
        {'slug': 'shapes-polymorphism', 'why': 'One call, many shapes.'},
    ],
    statement=r'''Operators are polymorphism too: `a + b` asks `a`'s class how to add. Write `Vector2(x, y)` with integer `x` and `y` (anything else raises `TypeError`; `bool` is not accepted). It is **immutable**: setting an attribute raises `AttributeError`.

- `v + w`, `v - w` with another `Vector2` give a `Vector2`; with anything else they return `NotImplemented` (so Python raises `TypeError`).
- `v * k` and `k * v` with an `int` `k` (not a `bool`) scale both parts; with anything else (including a `Vector2` and a `float`) `NotImplemented`.
- `v @ w` is the dot product (an `int`); `-v` negates; `abs(v)` is the length as a `float` (use `math.hypot`).
- `v == w` is true for the same parts; against a non-vector it must **not** be true and must not raise. Equal vectors have equal hashes.
- `bool(v)` is `False` only for the zero vector.
- `len(v)` is 2, `v[0]` and `v[1]` are the parts (any other index raises `IndexError`), and `x, y = v` unpacks.
- Vectors sort by `(x, y)`: `<`, so `sorted` and `max` work. Comparing with a non-vector raises `TypeError`.
- `repr(v)` is `Vector2(1, 2)`.

**Examples**

```python
Vector2(1, 2) + Vector2(3, 4)    # Vector2(4, 6)
3 * Vector2(1, -1)               # Vector2(3, -3)
abs(Vector2(3, 4))               # 5.0
```''',
    starter=r'''class Vector2:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

v, w = Vector2(1, 2), Vector2(3, 4)
assert repr(v + w) == "Vector2(4, 6)" and repr(w - v) == "Vector2(2, 2)" and repr(-v) == "Vector2(-1, -2)"
assert repr(v * 3) == "Vector2(3, 6)" and repr(3 * v) == "Vector2(3, 6)" and repr(v * 0) == "Vector2(0, 0)" and repr(-2 * w) == "Vector2(-6, -8)"
assert v @ w == 11 and isinstance(v @ w, int) and Vector2(1, 0) @ Vector2(0, 1) == 0
assert abs(Vector2(3, 4)) == 5.0 and isinstance(abs(Vector2(3, 4)), float) and abs(Vector2(0, 0)) == 0.0 and abs(Vector2(-6, -8)) == 10.0
assert v == Vector2(1, 2) and v != w and not (v != Vector2(1, 2))
assert (v == (1, 2)) is False and (v == None) is False and (v == 1) is False and (v != (1, 2)) is True
assert hash(v) == hash(Vector2(1, 2)) and len({v, Vector2(1, 2), w}) == 2
assert bool(Vector2(0, 0)) is False and bool(Vector2(0, 1)) is True and bool(Vector2(1, 0)) is True
assert len(v) == 2 and v[0] == 1 and v[1] == 2
x, y = w
assert (x, y) == (3, 4) and list(w) == [3, 4]
assert sorted([Vector2(2, 1), Vector2(1, 5), Vector2(1, 2)]) == [Vector2(1, 2), Vector2(1, 5), Vector2(2, 1)]
assert max(Vector2(0, 9), Vector2(1, 0)) == Vector2(1, 0) and Vector2(1, 2) < Vector2(1, 3) and not Vector2(1, 3) < Vector2(1, 3) and Vector2(2, 0) > Vector2(1, 9)
assert sum([Vector2(1, 1), Vector2(2, 2)], Vector2(0, 0)) == Vector2(3, 3)
assert raises(IndexError, v.__getitem__, 2) and raises(IndexError, v.__getitem__, -1)
assert raises(TypeError, lambda: v + 1) and raises(TypeError, lambda: 1 + v) and raises(TypeError, lambda: v - (1, 2)) and raises(TypeError, lambda: v + None)
assert raises(TypeError, lambda: v * 1.5) and raises(TypeError, lambda: v * w) and raises(TypeError, lambda: v * True) and raises(TypeError, lambda: True * v) and raises(TypeError, lambda: v * "2") and raises(TypeError, lambda: 2.0 * v)
assert raises(TypeError, lambda: v @ 3) and raises(TypeError, lambda: v < (1, 2)) and raises(TypeError, lambda: v < 5)
for bad in (1.0, True, "1", None):
    assert raises(TypeError, Vector2, bad, 0), bad
    assert raises(TypeError, Vector2, 0, bad), bad
assert raises(AttributeError, setattr, v, "x", 5) and raises(AttributeError, setattr, v, "z", 5)
assert raises(AttributeError, setattr, v, "_x", 5) and v == Vector2(1, 2) and repr(v) == "Vector2(1, 2)"
class Friend:
    def __radd__(self, other):
        return "radd"
    def __rsub__(self, other):
        return "rsub"
    def __rmul__(self, other):
        return "rmul"
    def __rmatmul__(self, other):
        return "rmatmul"
    def __eq__(self, other):
        return "eq"
class Fake:
    _x = 1
    _y = 1
assert v + Friend() == "radd" and v - Friend() == "rsub" and v * Friend() == "rmul" and v @ Friend() == "rmatmul" and (v == Friend()) == "eq"
assert raises(TypeError, lambda: v - Fake()) and raises(TypeError, lambda: v + Fake()) and raises(TypeError, lambda: v @ Fake()) and (v == Fake()) is False
assert Vector2(1, 2) != Vector2(1, 3) and Vector2(1, 2) != Vector2(0, 2) and Vector2(1, 2) != Vector2(2, 1)
assert hash(Vector2(1, 2)) != hash(Vector2(1, 3)) and hash(Vector2(1, 2)) != hash(Vector2(5, 2))''',
    solution=r'''import math


class Vector2:
    __slots__ = ("_x", "_y")

    def __init__(self, x, y):
        if type(x) is not int or type(y) is not int:
            raise TypeError("x and y must be ints")
        object.__setattr__(self, "_x", x)
        object.__setattr__(self, "_y", y)

    def __setattr__(self, name, value):
        raise AttributeError("a Vector2 cannot be changed")

    def __add__(self, other):
        if not isinstance(other, Vector2):
            return NotImplemented
        return Vector2(self._x + other._x, self._y + other._y)

    def __sub__(self, other):
        if not isinstance(other, Vector2):
            return NotImplemented
        return Vector2(self._x - other._x, self._y - other._y)

    def __mul__(self, k):
        if type(k) is not int:
            return NotImplemented
        return Vector2(self._x * k, self._y * k)

    __rmul__ = __mul__

    def __matmul__(self, other):
        if not isinstance(other, Vector2):
            return NotImplemented
        return self._x * other._x + self._y * other._y

    def __neg__(self):
        return Vector2(-self._x, -self._y)

    def __abs__(self):
        return math.hypot(self._x, self._y)

    def __eq__(self, other):
        if not isinstance(other, Vector2):
            return NotImplemented
        return (self._x, self._y) == (other._x, other._y)

    def __hash__(self):
        return hash((self._x, self._y))

    def __bool__(self):
        return bool(self._x or self._y)

    def __len__(self):
        return 2

    def __getitem__(self, index):
        if index not in (0, 1):
            raise IndexError("a Vector2 has two parts")
        return (self._x, self._y)[index]

    def __iter__(self):
        return iter((self._x, self._y))

    def __lt__(self, other):
        if not isinstance(other, Vector2):
            return NotImplemented
        return (self._x, self._y) < (other._x, other._y)

    def __repr__(self):
        return f"Vector2({self._x}, {self._y})"''',
    explanation=r'''Each operator is a method that decides what it can work with. The rule that makes this polymorphic and safe is to **return `NotImplemented`**, not raise, when the other side is not something you understand: Python then tries the other operand's reflected method and finally raises `TypeError` itself. That is also why `3 * v` works, because `int.__mul__` gives up and `Vector2.__rmul__` answers.

`__eq__` returning `NotImplemented` against a tuple gives `False` without an exception, and defining `__eq__` removes the default `__hash__`, so you write one that matches. Once `__iter__`, `__len__`, `__getitem__` and `__lt__` exist, built-ins such as `sorted`, `max`, `sum` and tuple unpacking just work on your class.''',
    hints=[
        r'''Return `NotImplemented` (do not raise) from an operator when `other` is the wrong type.''',
        r'''`__rmul__` can simply be the same function as `__mul__`.''',
        r'''Write `__hash__` yourself once you write `__eq__`, and check `type(k) is int` to keep `True` out.''',
    ],
),
P(
    slug='polymorphism-span-like-range', title='Polymorphism: A Sequence the Built-ins Accept', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a small range-like class whose len, in, indexing, slicing, reversed, equality and printing work with the built-ins, without storing the numbers.',
    related=[
        {'slug': 'oop-animal-sounds', 'why': 'One loop, many objects.'},
        {'slug': 'oop-playlist', 'why': 'A collection class that others can loop over.'},
    ],
    statement=r'''Write `Span(start, stop, step=1)`, a lazy arithmetic progression like `range`, but your own class. It must **not** store the numbers (a span of a billion values must work).

- Arguments must be `int` (not `bool`), else `TypeError`; `step == 0` raises `ValueError`.
- It holds the values `start, start + step, ...` that stay before `stop` (after `stop` when `step` is negative), like `range`.
- `len(s)`; `bool(s)` is false when empty; `iter(s)` yields the values; `reversed(s)` yields them backwards.
- `s[i]` with an `int` (negative counts from the end; out of range raises `IndexError`; a non-int, non-slice raises `TypeError`). `s[a:b:c]` returns another `Span`.
- `x in s` is true for the values of the span (a non-`int` is never in it).
- `s == t` is true when both are spans with the **same values** (two empty spans are equal); against a non-span it must not be true. Equal spans have equal hashes.
- `repr(s)` is `Span(start, stop, step)`.

**Examples**

```python
s = Span(0, 10, 3)
list(s), len(s), s[-1], 6 in s, 7 in s     # ([0, 3, 6, 9], 4, 9, True, False)
list(s[::-1])                               # [9, 6, 3, 0]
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

s = Span(0, 10, 3)
assert list(s) == [0, 3, 6, 9] and len(s) == 4 and s[0] == 0 and s[3] == 9 and s[-1] == 9 and s[-4] == 0
assert 6 in s and 7 not in s and 12 not in s and -3 not in s and 10 not in s and 9 in s
assert list(Span(0, 5)) == [0, 1, 2, 3, 4] and len(Span(0, 5)) == 5
assert list(Span(10, 0, -3)) == [10, 7, 4, 1] and len(Span(10, 0, -3)) == 4 and Span(10, 0, -3)[-1] == 1
assert 4 in Span(10, 0, -3) and 0 not in Span(10, 0, -3) and 10 in Span(10, 0, -3) and 11 not in Span(10, 0, -3)
assert len(Span(9, 0, -3)) == 3 and list(Span(9, 0, -3)) == [9, 6, 3] and len(Span(0, 9, 3)) == 3
assert 9 not in Span(0, 9, 3) and 0 not in Span(9, 0, -3) and 0 in s and 3 in s and 8 in Span(0, 9, 4) and 3 in Span(9, 0, -3)
assert len(Span(3, 3)) == 0 and len(Span(5, 3)) == 0 and len(Span(3, 5, -1)) == 0 and list(Span(5, 3)) == []
assert bool(Span(0, 1)) is True and bool(Span(0, 0)) is False
assert list(reversed(s)) == [9, 6, 3, 0] and list(reversed(Span(10, 0, -3))) == [1, 4, 7, 10] and list(reversed(Span(0, 0))) == []
assert list(s[1:3]) == [3, 6] and list(s[::-1]) == [9, 6, 3, 0] and list(s[::2]) == [0, 6] and list(s[-2:]) == [6, 9] and list(s[:0]) == []
assert isinstance(s[1:3], Span) and list(Span(10, 0, -3)[1:]) == [7, 4, 1] and list(Span(10, 0, -3)[::-1]) == [1, 4, 7, 10]
assert list(s[100:]) == [] and list(s[::-3]) == [9, 0]
assert s == Span(0, 10, 3) and s == Span(0, 12, 3) and s != Span(0, 9, 3) and Span(0, 0) == Span(5, 1) and Span(1, 2) != Span(2, 3)
assert (s == [0, 3, 6, 9]) is False and (s == None) is False and (s != [0, 3, 6, 9]) is True
assert hash(s) == hash(Span(0, 12, 3)) and len({s, Span(0, 12, 3), Span(0, 5)}) == 2
assert repr(s) == "Span(0, 10, 3)" and repr(Span(2, 4)) == "Span(2, 4, 1)"
assert sum(Span(1, 101)) == 5050 and max(s) == 9 and sorted(s, reverse=True) == [9, 6, 3, 0] and list(zip(Span(0, 3), "abc")) == [(0, "a"), (1, "b"), (2, "c")]
big = Span(0, 10 ** 12, 7)
assert len(big) == 142857142858 and big[-1] == 999999999999 and 14 in big and 15 not in big
assert 2.0 not in s and "3" not in s and None not in s and True not in Span(2, 5)
assert raises(IndexError, s.__getitem__, 4) and raises(IndexError, s.__getitem__, -5) and raises(IndexError, Span(0, 0).__getitem__, 0)
assert raises(TypeError, s.__getitem__, 1.0) and raises(TypeError, s.__getitem__, "1") and raises(TypeError, s.__getitem__, None)
assert raises(ValueError, Span, 0, 5, 0)
for bad in (1.0, True, "1", None):
    assert raises(TypeError, Span, bad, 5), bad
    assert raises(TypeError, Span, 0, bad), bad
    assert raises(TypeError, Span, 0, 5, bad), bad''',
    solution=r'''class Span:
    def __init__(self, start, stop, step=1):
        for value in (start, stop, step):
            if type(value) is not int:
                raise TypeError("start, stop and step must be ints")
        if step == 0:
            raise ValueError("step must not be zero")
        self.start, self.stop, self.step = start, stop, step

    def __len__(self):
        if self.step > 0:
            return max(0, (self.stop - self.start + self.step - 1) // self.step)
        return max(0, (self.start - self.stop - self.step - 1) // -self.step)

    def __iter__(self):
        value = self.start
        while (self.step > 0 and value < self.stop) or (self.step < 0 and value > self.stop):
            yield value
            value += self.step

    def __reversed__(self):
        n = len(self)
        if n == 0:
            return iter(())
        last = self.start + (n - 1) * self.step
        return iter(Span(last, self.start - self.step, -self.step))

    def __getitem__(self, index):
        n = len(self)
        if isinstance(index, slice):
            a, b, c = index.indices(n)
            return Span(self.start + a * self.step, self.start + b * self.step, self.step * c)
        if type(index) is not int:
            raise TypeError("index must be an int or a slice")
        if index < 0:
            index += n
        if not 0 <= index < n:
            raise IndexError("Span index out of range")
        return self.start + index * self.step

    def __contains__(self, item):
        if type(item) is not int:
            return False
        if self.step > 0:
            inside = self.start <= item < self.stop
        else:
            inside = self.stop < item <= self.start
        return inside and (item - self.start) % self.step == 0

    def __eq__(self, other):
        if not isinstance(other, Span):
            return NotImplemented
        return len(self) == len(other) and all(a == b for a, b in zip(self, other))

    def __hash__(self):
        return hash(tuple(self))

    def __repr__(self):
        return f"Span({self.start}, {self.stop}, {self.step})"''',
    explanation=r'''`Span` never holds its values; every behaviour is a formula over `start`, `stop` and `step`, so a span of a trillion numbers costs nothing. What makes it polymorphic is the set of special methods: with `__len__`, `__iter__`, `__getitem__`, `__contains__` and `__reversed__`, the built-ins `sum`, `max`, `sorted`, `zip` and `in` treat it like any other sequence, and your class never appears in their code.

Slicing is the neat part: `slice.indices(n)` turns any slice into a start, stop and step over positions, and an arithmetic progression of positions is still an arithmetic progression of values. Equality compares the values, so `Span(0, 0)` equals `Span(5, 1)`, which is why `__hash__` is built from the values too.''',
    hints=[
        r'''Work out `len` for positive and negative steps first; everything else can use it.''',
        r'''For a slice, call `index.indices(len(self))` and map positions `a, b, c` to `Span(start + a*step, start + b*step, step*c)`.''',
        r'''Make `__eq__` compare values and return `NotImplemented` for a non-span.''',
    ],
),
P(
    slug='polymorphism-find-isinstance-ladders', title='Polymorphism: Find the isinstance Ladders in Source Code', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a checker that reads Python source with ast and reports every if/elif chain that asks isinstance about the same variable, the smell that polymorphism removes.',
    related=[
        {'slug': 'python-solid-strategy-registry', 'why': 'What to replace a ladder with.'},
        {'slug': 'oop-discount-polymorphism', 'why': 'A ladder turned into objects.'},
    ],
    statement=r'''Write `find_isinstance_ladders(source)` that parses Python source text with the `ast` module and returns a list of `(function, line, variable, branches)` tuples, one for each **ladder**, sorted by `line`.

A ladder is an `if` / `elif` / `elif` ... chain that **starts** with a test of the form `isinstance(NAME, ...)` and continues with more `elif` branches that test `isinstance` on the **same** `NAME`; it must have **at least two** such branches. Details:

- Count only the branches from the top of the chain while they test `isinstance` on that same name; stop at the first one that does not.
- Report the chain once, at its first `if` (its `line`), not once per `elif`.
- `function` is the name of the nearest enclosing `def`/`async def`, or `"<module>"`.
- `isinstance(x, (A, B))` is one branch. Only `isinstance(<plain name>, <anything>)` with exactly two arguments counts.
- A ladder nested inside the body of another ladder is reported too.
- A non-`str` raises `TypeError`; source that does not parse raises `ValueError`.

**Examples**

```python
find_isinstance_ladders("def f(x):\n    if isinstance(x, int):\n        return 1\n    elif isinstance(x, str):\n        return 2\n")
# [('f', 2, 'x', 2)]
```''',
    starter=r'''def find_isinstance_ladders(source):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

LADDER = """def area(shape):
    if isinstance(shape, Circle):
        return 3 * shape.r
    elif isinstance(shape, Square):
        return shape.s
    elif isinstance(shape, Tri):
        return shape.b
    else:
        raise TypeError
"""
assert find_isinstance_ladders(LADDER) == [("area", 2, "shape", 3)]
assert find_isinstance_ladders("") == [] and find_isinstance_ladders("x = 1\n") == []
ONE = """def f(x):
    if isinstance(x, int):
        return 1
    return 0
"""
assert find_isinstance_ladders(ONE) == []
SEPARATE = """def f(x):
    if isinstance(x, int):
        return 1
    if isinstance(x, str):
        return 2
"""
assert find_isinstance_ladders(SEPARATE) == []
DIFFERENT = """def f(x, y):
    if isinstance(x, int):
        return 1
    elif isinstance(y, str):
        return 2
"""
assert find_isinstance_ladders(DIFFERENT) == []
STOPS = """def f(x):
    if isinstance(x, int):
        return 1
    elif isinstance(x, str):
        return 2
    elif x is None:
        return 3
    elif isinstance(x, float):
        return 4
"""
assert find_isinstance_ladders(STOPS) == [("f", 2, "x", 2)]
STARTS_LATE = """def f(x):
    if x is None:
        return 0
    elif isinstance(x, int):
        return 1
    elif isinstance(x, str):
        return 2
"""
assert find_isinstance_ladders(STARTS_LATE) == []
TUPLE = """def f(x):
    if isinstance(x, (int, float)):
        return 1
    elif isinstance(x, (str, bytes)):
        return 2
"""
assert find_isinstance_ladders(TUPLE) == [("f", 2, "x", 2)]
NOTNAME = """def f(x):
    if isinstance(x.y, int):
        return 1
    elif isinstance(x.y, str):
        return 2
    if isinstance(x, int, 3):
        return 3
    elif isinstance(x, str, 3):
        return 4
    if not isinstance(x, int):
        return 5
    elif not isinstance(x, str):
        return 6
"""
assert find_isinstance_ladders(NOTNAME) == []
METHODS = """class A:
    def go(self, item):
        if isinstance(item, int):
            return 1
        elif isinstance(item, str):
            return 2

def top(a):
    def inner(b):
        if isinstance(b, int):
            return 1
        elif isinstance(b, str):
            return 2
    if isinstance(a, int):
        return 1
    elif isinstance(a, str):
        return 2
    return inner(a)

async def later(z):
    if isinstance(z, int):
        pass
    elif isinstance(z, str):
        pass
"""
assert find_isinstance_ladders(METHODS) == [("go", 3, "item", 2), ("inner", 10, "b", 2), ("top", 14, "a", 2), ("later", 21, "z", 2)]
MODULE = """if isinstance(v, int):
    pass
elif isinstance(v, str):
    pass
"""
assert find_isinstance_ladders(MODULE) == [("<module>", 1, "v", 2)]
NESTED = """def f(x, y):
    if isinstance(x, int):
        if isinstance(y, int):
            return 1
        elif isinstance(y, str):
            return 2
    elif isinstance(x, str):
        return 3
"""
assert find_isinstance_ladders(NESTED) == [("f", 2, "x", 2), ("f", 3, "y", 2)]
TWO = """def f(x):
    if isinstance(x, int):
        return 1
    elif isinstance(x, str):
        return 2


def g(y):
    if isinstance(y, int):
        return 1
    elif isinstance(y, str):
        return 2
"""
assert find_isinstance_ladders(TWO) == [("f", 2, "x", 2), ("g", 9, "y", 2)]
ELSEIF = """def f(x):
    if isinstance(x, int):
        return 1
    else:
        if isinstance(x, str):
            return 2
        print("other")
"""
assert find_isinstance_ladders(ELSEIF) == []
INNER = """def f(x):
    if isinstance(x, int):
        return 1
    else:
        if isinstance(x, str):
            return 2
        elif isinstance(x, bytes):
            return 3
        print("other")
"""
assert find_isinstance_ladders(INNER) == [("f", 5, "x", 2)]
OTHERCALLS = """def f(x):
    if issubclass(x, int):
        return 1
    elif issubclass(x, str):
        return 2
    if isinstance(x, int, foo=1):
        return 3
    elif isinstance(x, str, foo=1):
        return 4
    if obj.isinstance(x, int):
        return 5
    elif obj.isinstance(x, str):
        return 6
    if check(x, int):
        return 7
    elif check(x, str):
        return 8
"""
assert find_isinstance_ladders(OTHERCALLS) == []
assert raises(ValueError, find_isinstance_ladders, "def f(:\n") and raises(ValueError, find_isinstance_ladders, "if x\n    pass")
assert raises(TypeError, find_isinstance_ladders, None) and raises(TypeError, find_isinstance_ladders, b"x = 1") and raises(TypeError, find_isinstance_ladders, 5)''',
    solution=r'''import ast


def find_isinstance_ladders(source):
    if not isinstance(source, str):
        raise TypeError("source must be a string")
    try:
        tree = ast.parse(source)
    except SyntaxError:
        raise ValueError("source does not parse")

    elif_ids = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.If) and len(node.orelse) == 1 and isinstance(node.orelse[0], ast.If):
            elif_ids.add(id(node.orelse[0]))

    def checked_name(test):
        if (isinstance(test, ast.Call) and isinstance(test.func, ast.Name) and test.func.id == "isinstance"
                and len(test.args) == 2 and not test.keywords and isinstance(test.args[0], ast.Name)):
            return test.args[0].id
        return None

    found = []

    def visit(node, function):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            function = node.name
        if isinstance(node, ast.If) and id(node) not in elif_ids:
            variable = checked_name(node.test)
            if variable is not None:
                count, current = 0, node
                while current is not None and checked_name(current.test) == variable:
                    count += 1
                    nxt = current.orelse
                    current = nxt[0] if len(nxt) == 1 and isinstance(nxt[0], ast.If) else None
                if count >= 2:
                    found.append((function, node.lineno, variable, count))
        for child in ast.iter_child_nodes(node):
            visit(child, function)

    visit(tree, "<module>")
    return sorted(found, key=lambda item: item[1])''',
    explanation=r'''An `isinstance` ladder is a function that has to be edited for every new type, which is what polymorphism removes. Finding one in source is a small tree walk: in the `ast`, an `elif` is an `If` that sits alone in the `orelse` of another `If`, so the first pass collects those `elif` nodes (they are *continuations*, not ladders of their own), and the second pass starts a chain only at the top.

Counting stops at the first branch that tests something else, so `x is None` in the middle ends the ladder; the chain must also begin with `isinstance`. The nearest-`def` rule falls out of passing the current function name down the recursion.''',
    hints=[
        r'''Find every `If` that is the only statement in another `If`'s `orelse`: those are `elif`s and are not chain heads.''',
        r'''Write a helper that returns the variable name when a test is `isinstance(<name>, ...)`, else `None`.''',
        r'''Walk the tree recursively and carry the name of the enclosing function in a parameter.''',
    ],
),
]
