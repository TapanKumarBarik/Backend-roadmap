# LLD 27.7 (Dunder methods and the data model): a sequence that behaves like a list, a Version that orders and hashes correctly, and a Pipeline built with | and ().
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-07-dunder-methods.py
LECTURE = 'lld/27-python-interview/07-dunder-methods-and-the-data-model/README.md'

PROBLEMS = [
P(
    slug='py-sparse-list', title='A Sparse List That Acts Like a Built-in Sequence', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Implement len, indexing with negatives and slices, item assignment, iteration, in, bool and == so a mostly-default list stores only the cells that differ.',
    related=[
        {'slug': 'lld-polynomial', 'why': 'Another class that stores only what matters.'},
        {'slug': 'oop-money-operators', 'why': 'More of the data model: operators on your own class.'},
    ],
    statement=r'''Write `SparseList(size, default=0)`: a list of fixed `size` that stores **only** the cells whose value differs from `default`.

- `size` is an `int` of at least 0 (`bool` not allowed): else `ValueError`.
- `len(s)` is `size`. `s[i]` accepts negative indexes and raises `IndexError` outside `-size..size-1`; a non-int, non-slice index raises `TypeError`. `s[a:b:c]` returns a plain **list** of the values, as a list would.
- `s[i] = value` stores the value (assigning `default` removes the cell from storage). Slice assignment raises `TypeError`. `del s[i]` sets the cell back to the default.
- `iter(s)` yields all `size` values in order; `value in s` works (including the default, when at least one cell holds it).
- `s.stored()` is the number of cells kept in storage.
- `bool(s)` is `True` when at least one cell differs from the default (it is **not** based on `len`).
- `s == other` is `True` for another `SparseList` or a `list` that has the same values in the same order; other types compare unequal. Unhashable.
- `repr(s)` is `SparseList(size=5, {1: 7, 3: 2})` with the stored cells in index order, and `{}` when there are none.

**Example**

```python
s = SparseList(5); s[3] = 9
list(s), s.stored(), s[-2]    # ([0, 0, 0, 9, 0], 1, 9)
```''',
    starter=r'''class SparseList:
    def __init__(self, size, default=0):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

s = SparseList(5)
assert len(s) == 5 and s.stored() == 0 and not s and list(s) == [0, 0, 0, 0, 0] and repr(s) == "SparseList(size=5, {})"
s[3] = 9
s[1] = 7
assert s[3] == 9 and s[-2] == 9 and s[0] == 0 and s[-5] == 0 and s[1] == 7 and s[-4] == 7
assert s.stored() == 2 and bool(s) is True and list(s) == [0, 7, 0, 9, 0] and repr(s) == "SparseList(size=5, {1: 7, 3: 9})"
s[-1] = 4
assert list(s) == [0, 7, 0, 9, 4] and s.stored() == 3
s[1] = 0
assert s.stored() == 2 and list(s) == [0, 0, 0, 9, 4] and repr(s) == "SparseList(size=5, {3: 9, 4: 4})"
del s[3]
assert list(s) == [0, 0, 0, 0, 4] and s.stored() == 1
assert s[1:4] == [0, 0, 0] and s[::-1] == [4, 0, 0, 0, 0] and s[::2] == [0, 0, 4] and s[3:] == [0, 4] and s[10:] == [] and type(s[1:3]) is list
for bad in (5, -6, 100):
    assert raises(IndexError, s.__getitem__, bad), bad
assert raises(IndexError, s.__setitem__, 5, 1) and raises(IndexError, s.__setitem__, -6, 1) and raises(IndexError, s.__delitem__, 5)
assert raises(TypeError, s.__getitem__, "a") and raises(TypeError, s.__getitem__, 1.5) and raises(TypeError, s.__getitem__, None) and raises(TypeError, s.__setitem__, slice(0, 2), [1, 2]) and raises(TypeError, s.__setitem__, "a", 1)
assert 4 in s and 0 in s and 7 not in s and 99 not in s
t10 = SparseList(10)
t10[2] = 7
assert 7 in t10 and 2 not in t10 and 0 in t10
del t10[0]
del t10[9]
assert t10.stored() == 1 and list(t10)[2] == 7
big = SparseList(2, default=int("1000"))
big[0] = int("1000")
big[1] = int("999") + 1
assert big.stored() == 0 and not big
word = SparseList(3, default="x")
word[1] = "y"
assert repr(word) == "SparseList(size=3, {1: 'y'})"
ones = SparseList(2, default=1)
other_ones = SparseList(2)
other_ones[0] = 1
other_ones[1] = 1
assert ones == other_ones and other_ones == ones and ones == [1, 1]
full = SparseList(2)
full[0] = 1
full[1] = 2
assert 0 not in full and 1 in full and list(full) == [1, 2]
assert SparseList(3, default="x")[1] == "x" and list(SparseList(2, default=None)) == [None, None] and not SparseList(2, default=None)
d = SparseList(3, default=-1)
d[1] = 5
assert list(d) == [-1, 5, -1] and d.stored() == 1 and repr(d) == "SparseList(size=3, {1: 5})" and -1 in d
d[1] = -1
assert d.stored() == 0 and not d
assert SparseList(0).stored() == 0 and len(SparseList(0)) == 0 and list(SparseList(0)) == [] and not SparseList(0) and 0 not in SparseList(0)
assert raises(IndexError, SparseList(0).__getitem__, 0)
a, b = SparseList(3), SparseList(3)
a[1] = 1
b[1] = 1
assert a == b and not (a != b) and a == [0, 1, 0] and a != [0, 1] and a != [0, 1, 1] and a != "abc" and a != 5 and a != SparseList(4)
b[2] = 3
assert a != b and b != [0, 1, 0]
assert a.__eq__("abc") is NotImplemented and a.__eq__(5) is NotImplemented and a.__eq__(None) is NotImplemented
assert SparseList(2, default=1) == [1, 1] and SparseList(2, default=1) == SparseList(2, default=1)
try:
    hash(a)
    raise AssertionError("hashable")
except TypeError:
    pass
for bad in (-1, 1.5, "3", None, True):
    assert raises(ValueError, SparseList, bad), bad
it = iter(a)
assert next(it) == 0 and next(it) == 1 and list(it) == [0]
assert sum(a) == 1 and max(a) == 1 and list(reversed(a)) == [0, 1, 0] and sorted(SparseList(3)) == [0, 0, 0]
assert [x for x in SparseList(2, default="z")] == ["z", "z"]''',
    solution=r'''class SparseList:
    def __init__(self, size, default=0):
        if type(size) is not int or size < 0:
            raise ValueError("size must be an int of at least 0")
        self._size = size
        self._default = default
        self._cells = {}

    def __len__(self):
        return self._size

    def _index(self, i):
        if type(i) is not int:
            raise TypeError("an index must be an int")
        if not -self._size <= i < self._size:
            raise IndexError("index out of range")
        return i % self._size

    def __getitem__(self, i):
        if isinstance(i, slice):
            return [self._cells.get(k, self._default) for k in range(*i.indices(self._size))]
        return self._cells.get(self._index(i), self._default)

    def __setitem__(self, i, value):
        k = self._index(i)
        if value == self._default:
            self._cells.pop(k, None)
        else:
            self._cells[k] = value

    def __delitem__(self, i):
        self._cells.pop(self._index(i), None)

    def __iter__(self):
        for k in range(self._size):
            yield self._cells.get(k, self._default)

    def __contains__(self, value):
        if value == self._default:
            return len(self._cells) < self._size
        return value in self._cells.values()

    def stored(self):
        return len(self._cells)

    def __bool__(self):
        return bool(self._cells)

    def __eq__(self, other):
        if isinstance(other, SparseList):
            return list(self) == list(other)
        if isinstance(other, list):
            return list(self) == other
        return NotImplemented

    __hash__ = None

    def __repr__(self):
        cells = ", ".join(str(k) + ": " + repr(v) for k, v in sorted(self._cells.items()))
        return "SparseList(size=" + str(self._size) + ", {" + cells + "})"''',
    explanation=r'''Every one of these is Python calling a method **on the type**: `len(s)` is `type(s).__len__(s)`, `s[-2]` is `__getitem__(-2)`, and `x in s` is `__contains__`. A class that defines only `__getitem__` and `__len__` is already iterable and reversible through the old sequence protocol; here `__iter__` is written out so that it does not call `__getitem__` for every cell.

Two lines are classic interview points. `__bool__` is separate from `__len__`: `bool(s)` would otherwise be `size > 0`, which is not what "empty" means for a sparse list. And a class that defines `__eq__` and not `__hash__` becomes unhashable; here that is made explicit with `__hash__ = None`, because the list can change. `slice.indices(size)` does the clamping and negative handling for you.''',
    hints=[
        r'''Keep a dict from index to value and a `default`; `dict.get(k, default)` reads a cell.''',
        r'''Turn a negative index into a real one with `i % size` after checking the range.''',
        r'''`range(*slice_obj.indices(size))` gives the positions for a slice.''',
    ],
),
P(
    slug='py-version-number', title='A Version Class That Sorts, Hashes and Compares Correctly', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Compare 1.2.10 against 1.2.9 by number, treat 1.0 and 1 as equal with equal hashes, and return NotImplemented for strangers.',
    related=[
        {'slug': 'money-value-object', 'why': 'Equality, hashing and ordering of a value.'},
        {'slug': 'lld-time-interval', 'why': 'A small comparable record.'},
    ],
    statement=r'''Write `Version(text)` for dotted version numbers such as `"1.2.10"`.

- `text` must be a `str` (`TypeError`) of 1 to 4 parts separated by single dots, each part digits only (`ValueError` for `""`, `"1..2"`, `".1"`, `"1."`, `"a.b"`, `"-1"`, `"1.2.3.4.5"`); surrounding spaces are ignored.
- `v.parts` is the tuple of ints as written: `Version("1.0").parts == (1, 0)`.
- Versions compare **by number, not by text**, and missing trailing parts count as zero: `Version("1.2.10") > Version("1.2.9")`, `Version("1.0") == Version("1")`.
- All six comparisons work (`==`, `!=`, `<`, `<=`, `>`, `>=`). Against a value that is not a `Version` return `NotImplemented`, so `==` is `False` and `<` raises `TypeError`.
- Equal versions have equal hashes (`hash(Version("1.0")) == hash(Version("1"))`), so they work as dict keys and in sets.
- `str(v)` is the cleaned text (`"1.2.10"`); `repr(v)` is `Version('1.2.10')`.
- `v.bump(level)` returns a **new** version: `"major"` (`2.0.0` from `1.2.3`), `"minor"` (`1.3.0`), `"patch"` (`1.2.4`); missing parts count as 0; the result always has three parts; any other level raises `ValueError`.

**Example**

```python
sorted([Version("1.10"), Version("1.2"), Version("1.9")])   # 1.2, 1.9, 1.10
```''',
    starter=r'''class Version:
    def __init__(self, text):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

v = Version("1.2.10")
assert v.parts == (1, 2, 10) and str(v) == "1.2.10" and repr(v) == "Version('1.2.10')" and Version(" 3 ").parts == (3,) and str(Version(" 3.0 ")) == "3.0"
assert Version("1.2.10") > Version("1.2.9") and Version("1.10") > Version("1.9") and Version("2") > Version("1.99.99")
assert Version("1.2.9") < Version("1.2.10") and Version("1.2") < Version("1.2.1") and not Version("1.2") < Version("1.2.0")
assert Version("1.0") == Version("1") and Version("1.0.0") == Version("1") and Version("1.2") == Version("1.2.0.0") and Version("1.2") != Version("1.2.1")
assert Version("1.2") <= Version("1.2.0") and Version("1.2") >= Version("1.2.0") and Version("1") <= Version("2") and Version("2") >= Version("1") and not Version("2") <= Version("1")
assert Version("1.0") != Version("1.0.1") and not Version("1.0") != Version("1")
assert not Version("2") > Version("2") and not Version("1.2") > Version("1.2.0") and not Version("2") < Version("2") and Version("2") <= Version("2")
assert hash(Version("1.0")) == hash(Version("1")) == hash(Version("1.0.0.0")) and hash(Version("1.2")) != hash(Version("1.3"))
assert len({Version("1.0"), Version("1"), Version("1.0.0"), Version("2")}) == 2
assert {Version("1.0"): "a"}[Version("1")] == "a"
assert [str(x) for x in sorted([Version("1.10"), Version("1.2"), Version("1.9")])] == ["1.2", "1.9", "1.10"]
assert str(max(Version("1.2.9"), Version("1.2.10"), Version("1.2"))) == "1.2.10" and str(min(Version("1.2.9"), Version("1.2.10"))) == "1.2.9"
assert (Version("1") == 1) is False and (Version("1") == "1") is False and (Version("1") != "1") is True and (Version("1") == None) is False
for fn in (lambda: Version("1") < 1, lambda: Version("1") > "1", lambda: Version("1") <= None, lambda: Version("1") >= 2.0):
    assert raises(TypeError, fn)
assert Version("1").__lt__(5) is NotImplemented and Version("1").__eq__(5) is NotImplemented and Version("1").__ge__("1") is NotImplemented
for bad in ("\u0661", "1.\u0662", "", "  ", "1..2", ".1", "1.", "a.b", "-1", "1.2.3.4.5", "1.-2", "1 2", "1.2a", "+1", "1_0"):
    assert raises(ValueError, Version, bad), bad
for bad in (1, 1.5, None, ["1"], b"1"):
    assert raises(TypeError, Version, bad), bad
base = Version("1.2.3")
assert str(base.bump("major")) == "2.0.0" and str(base.bump("minor")) == "1.3.0" and str(base.bump("patch")) == "1.2.4"
assert str(Version("1").bump("patch")) == "1.0.1" and str(Version("1.2").bump("minor")) == "1.3.0" and str(Version("9.9.9.9").bump("patch")) == "9.9.10"
assert str(base) == "1.2.3" and base.parts == (1, 2, 3) and type(base.bump("patch")) is Version and base.bump("patch") is not base
for bad in ("Major", "", "build", None, 1):
    assert raises(ValueError, base.bump, bad), bad
assert Version("1.2.3") == Version(" 1.2.3 ") and Version("007").parts == (7,) and Version("1.02").parts == (1, 2)''',
    solution=r'''class Version:
    def __init__(self, text):
        if type(text) is not str:
            raise TypeError("version must be a string")
        pieces = text.strip().split(".")
        if not 1 <= len(pieces) <= 4 or not all(p.isascii() and p.isdigit() for p in pieces):
            raise ValueError("not a version: " + repr(text))
        self.parts = tuple(int(p) for p in pieces)

    def _key(self):
        parts = list(self.parts)
        while len(parts) > 1 and parts[-1] == 0:
            parts.pop()
        return tuple(parts)

    def __eq__(self, other):
        if not isinstance(other, Version):
            return NotImplemented
        return self._key() == other._key()

    def __lt__(self, other):
        if not isinstance(other, Version):
            return NotImplemented
        return self._key() < other._key()

    def __le__(self, other):
        if not isinstance(other, Version):
            return NotImplemented
        return self._key() <= other._key()

    def __gt__(self, other):
        if not isinstance(other, Version):
            return NotImplemented
        return self._key() > other._key()

    def __ge__(self, other):
        if not isinstance(other, Version):
            return NotImplemented
        return self._key() >= other._key()

    def __hash__(self):
        return hash(self._key())

    def __str__(self):
        return ".".join(str(p) for p in self.parts)

    def __repr__(self):
        return "Version(" + repr(str(self)) + ")"

    def bump(self, level):
        major, minor, patch = (list(self.parts) + [0, 0, 0])[:3]
        if level == "major":
            return Version(str(major + 1) + ".0.0")
        if level == "minor":
            return Version(str(major) + "." + str(minor + 1) + ".0")
        if level == "patch":
            return Version(str(major) + "." + str(minor) + "." + str(patch + 1))
        raise ValueError("level must be major, minor or patch")''',
    explanation=r'''The whole problem is one idea: compare a **normalised key** and base everything on it. Stripping trailing zeros turns `1.0`, `1` and `1.0.0` into the same tuple `(1,)`, and tuples already compare number by number, which is why `1.2.10 > 1.2.9` and not the string answer. Hashing the same key keeps the rule "equal objects have equal hashes"; hashing `self.parts` would put `1.0` and `1` into different set buckets even though `==` says they are the same.

Returning `NotImplemented` (not `False`, not an exception) lets Python try the reflected operation on the other operand and finally fall back: `Version("1") == 1` becomes `False`, while `Version("1") < 1` becomes a `TypeError`, exactly as for built-in types. Note that `bump` goes through `Version(...)` so the new object is validated by the same code.''',
    hints=[
        r'''Write a `_key()` that drops trailing zeros and use it in every comparison and in `__hash__`.''',
        r'''Each comparison starts with `if not isinstance(other, Version): return NotImplemented`.''',
        r'''`"x".isdigit()` is true for some non-ASCII digits and false for `"-1"`; also check `isascii()`.''',
    ],
),
P(
    slug='py-callable-pipeline', title='A Pipeline Built With | and Called Like a Function', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Make a class whose objects compose with the | operator (on either side), are called like functions, and behave like a small sequence of stages.',
    related=[
        {'slug': 'python-pattern-chain-middleware', 'why': 'Stages run one after another.'},
        {'slug': 'lld-polynomial', 'why': 'Operator methods on your own class.'},
    ],
    statement=r'''Write `Pipeline(*funcs)`: a chain of functions applied in order.

- Every item must be callable, else `TypeError`. `Pipeline()` with no functions is the **identity**: `Pipeline()(5) == 5` (given anything but exactly one positional value it raises `TypeError`).
- `p(x)` passes `x` through every function and returns the result; `p(*args)` is not special: only the **first** function gets all the arguments (`*args, **kwargs`), the rest get one value.
- `p | f` returns a **new** `Pipeline` with `f` added at the end; `f | p` (a plain function on the left) returns a new `Pipeline` with `f` at the start (`__ror__`); `p | q` joins two pipelines **flattened** (no pipeline inside a pipeline). `p | 5` raises `TypeError` (return `NotImplemented`). The operands are never changed.
- `len(p)` is the number of functions, `iter(p)` yields them, `p[i]` returns a function (negative indexes work), `p[a:b]` returns a **Pipeline** of those functions. `bool(p)` is `True` when it has at least one function. `f in p` works.
- `p == q` when both are pipelines with the same functions in the same order; pipelines are hashable consistently with that.
- `repr(p)` is `Pipeline(a, b)` using each function's `__name__`, and `Pipeline()` when empty.

**Example**

```python
inc = lambda x: x + 1
(inc | Pipeline(str))(1)    # '2'
```''',
    starter=r'''class Pipeline:
    def __init__(self, *funcs):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def inc(x):
    return x + 1

def double(x):
    return x * 2

def to_text(x):
    return str(x)

p = Pipeline(inc, double)
assert p(3) == 8 and Pipeline()(5) == 5 and Pipeline(to_text)(3) == "3"
assert raises(TypeError, Pipeline()) and raises(TypeError, Pipeline(), 1, 2) and raises(TypeError, lambda: Pipeline()(x=1))
assert len(p) == 2 and len(Pipeline()) == 0 and bool(p) is True and bool(Pipeline()) is False
assert list(p) == [inc, double] and p[0] is inc and p[1] is double and p[-1] is double and inc in p and double in p and to_text not in p
assert raises(IndexError, p.__getitem__, 2) and raises(IndexError, p.__getitem__, -3) and raises(TypeError, p.__getitem__, "a")
assert repr(p) == "Pipeline(inc, double)" and repr(Pipeline()) == "Pipeline()" and repr(Pipeline(len)) == "Pipeline(len)"
q = p | to_text
assert isinstance(q, Pipeline) and q(3) == "8" and list(q) == [inc, double, to_text] and list(p) == [inc, double]
r = to_text | Pipeline(len)
assert isinstance(r, Pipeline) and r(12345) == 5 and list(r) == [to_text, len]
r2 = inc | p
assert list(r2) == [inc, inc, double] and r2(1) == 6 and list(p) == [inc, double]
both = p | Pipeline(to_text, len)
assert list(both) == [inc, double, to_text, len] and both(49) == 3 and len(both) == 4 and all(not isinstance(f, Pipeline) for f in both)
assert list(p | Pipeline()) == [inc, double] and list(Pipeline() | p) == [inc, double] and list(Pipeline() | inc) == [inc]
chain = Pipeline(inc) | double | to_text
assert isinstance(chain, Pipeline) and list(chain) == [inc, double, to_text] and chain(1) == "4"
assert raises(TypeError, lambda: p | 5) and raises(TypeError, lambda: 5 | p) and raises(TypeError, lambda: p | "text") and raises(TypeError, lambda: p | None)
assert raises(TypeError, Pipeline, inc, 5) and raises(TypeError, Pipeline, "x") and raises(TypeError, Pipeline, None)
sl = both[1:3]
assert isinstance(sl, Pipeline) and list(sl) == [double, to_text] and sl(4) == "8" and list(both[:1]) == [inc] and len(both[5:]) == 0 and list(both[::-1]) == [len, to_text, double, inc] and list(both[-2:]) == [to_text, len]
assert p == Pipeline(inc, double) and p != Pipeline(double, inc) and p != Pipeline(inc) and p != [inc, double] and p != "p" and p != (inc, double) and Pipeline() == Pipeline()
assert hash(p) != hash(Pipeline(double, inc)) and hash(Pipeline(inc)) != hash(Pipeline(double))
assert hash(p) == hash(Pipeline(inc, double)) and len({p, Pipeline(inc, double), Pipeline(double)}) == 2
def add(a, b, scale=1):
    return (a + b) * scale
mixed = Pipeline(add, double)
assert mixed(1, 2) == 6 and mixed(1, 2, scale=3) == 18 and mixed(a=1, b=1) == 4
assert raises(TypeError, Pipeline(inc), 1, 2) and raises(TypeError, Pipeline(inc, add), 1)
tracker = []
def a(x):
    tracker.append("a")
    return x
def b(x):
    tracker.append("b")
    return x
Pipeline(a, b, a)(0)
assert tracker == ["a", "b", "a"]
class Callable:
    def __call__(self, x):
        return x - 1
    __name__ = "minus_one"
m1 = Callable()
assert Pipeline(m1)(5) == 4 and repr(Pipeline(m1) | inc) == "Pipeline(minus_one, inc)" and (Pipeline(m1) | inc) == Pipeline(m1, inc)''',
    solution=r'''class Pipeline:
    def __init__(self, *funcs):
        for f in funcs:
            if not callable(f):
                raise TypeError("every stage must be callable")
        self._funcs = tuple(funcs)

    def __call__(self, *args, **kwargs):
        if not self._funcs:
            if len(args) != 1 or kwargs:
                raise TypeError("the empty pipeline takes one value")
            return args[0]
        value = self._funcs[0](*args, **kwargs)
        for f in self._funcs[1:]:
            value = f(value)
        return value

    @staticmethod
    def _stages(other):
        if isinstance(other, Pipeline):
            return other._funcs
        if callable(other):
            return (other,)
        return None

    def __or__(self, other):
        stages = self._stages(other)
        if stages is None:
            return NotImplemented
        return Pipeline(*self._funcs, *stages)

    def __ror__(self, other):
        stages = self._stages(other)
        if stages is None:
            return NotImplemented
        return Pipeline(*stages, *self._funcs)

    def __len__(self):
        return len(self._funcs)

    def __iter__(self):
        return iter(self._funcs)

    def __getitem__(self, i):
        if isinstance(i, slice):
            return Pipeline(*self._funcs[i])
        if type(i) is not int:
            raise TypeError("an index must be an int or a slice")
        return self._funcs[i]

    def __bool__(self):
        return bool(self._funcs)

    def __contains__(self, f):
        return f in self._funcs

    def __eq__(self, other):
        if not isinstance(other, Pipeline):
            return NotImplemented
        return self._funcs == other._funcs

    def __hash__(self):
        return hash(self._funcs)

    def __repr__(self):
        return "Pipeline(" + ", ".join(getattr(f, "__name__", repr(f)) for f in self._funcs) + ")"''',
    explanation=r'''`p | f` asks `p.__or__(f)`. For `f | p` the function `f` has no `__or__` that understands a `Pipeline`, so Python falls back to the **reflected** method `p.__ror__(f)`: that is the whole reason `__ror__` exists. Both methods return `NotImplemented` for things they cannot handle instead of raising, so `5 | p` ends as the usual `TypeError`.

Two details make it feel built-in. Joining flattens (`_stages` unpacks another pipeline), which keeps `len(p)` and `p[i]` meaningful. And `__bool__` and `__len__` agree here, but `__bool__` is written out so that an empty pipeline is false on purpose, not by accident.''',
    hints=[
        r'''Keep the functions in a tuple; `__call__` feeds the first function the arguments and the others a single value.''',
        r'''`__ror__(self, other)` runs for `other | self`; both `__or__` and `__ror__` return `NotImplemented` for non-callables.''',
        r'''Flatten: when the other side is a `Pipeline`, use its function tuple.''',
    ],
),
]
