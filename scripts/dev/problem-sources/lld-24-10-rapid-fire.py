# LLD 24.10 (Rapid-fire OOP revision): three problems on the classic traps: shared defaults and aliasing, attribute lookup order, float comparison.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-24-10-rapid-fire.py
LECTURE = 'lld/24-oop-interview-questions/10-rapid-fire-oop-revision-sheet/README.md'

PROBLEMS = [
P(
    slug='rapid-safe-basket', title='Rapid Fire: A Basket With No Shared State', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build a class that survives the mutable default argument and aliasing traps: every basket owns its list and never changes the list you gave it.',
    related=[
        {'slug': 'oop-class-vs-instance-attributes', 'why': 'Also about state shared by accident.'},
        {'slug': 'lld-hit-counter', 'why': 'Also a small stateful class.'},
    ],
    statement=r'''The two classic interview traps are `def __init__(self, items=[])` (every object shares one list) and `self.items = items` (the object shares the **caller's** list). Write a class that avoids both.

`Basket(items=None)`:

- `items` is `None` (an empty basket) or a list/tuple of strings; anything else, or a non-string inside, raises `ValueError`.
- The basket keeps its **own copy**: later changes to the list you passed in do not change the basket, and the basket never changes your list.
- `add(item)` appends a non-empty string (else `ValueError`) and returns the basket itself so calls can be chained.
- `items` is a read-only property returning a **tuple** of the contents, so callers cannot edit the inside.
- `copy()` returns a new, independent `Basket` with the same contents.
- `len(basket)` is the number of items.

**Examples**

```python
mine = ["milk"]
a = Basket(mine)
mine.append("eggs")
a.items            # ('milk',)
Basket().add("x").items   # ('x',) and a second Basket() starts empty
```''',
    starter=r'''class Basket:
    def __init__(self, items=None):
        ...

    @property
    def items(self):
        ...

    def add(self, item):
        ...

    def copy(self):
        ...

    def __len__(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert Basket().items == () and len(Basket()) == 0
a, b = Basket(), Basket()
a.add("x")
assert a.items == ("x",) and b.items == () and len(a) == 1 and len(b) == 0
mine = ["milk"]
c = Basket(mine)
mine.append("eggs")
assert c.items == ("milk",)
c.add("bread")
assert mine == ["milk", "eggs"] and c.items == ("milk", "bread")
assert Basket(("p", "q")).items == ("p", "q")
assert a.add("y") is a and a.items == ("x", "y")
assert Basket().add("1").add("2").add("3").items == ("1", "2", "3")
assert type(a.items) is tuple and raises(AttributeError, setattr, a, "items", ())
d = a.copy()
assert d is not a and d.items == a.items
d.add("z")
assert a.items == ("x", "y") and d.items == ("x", "y", "z")
a.add("w")
assert d.items == ("x", "y", "z") and len(a) == 3 and len(d) == 3
for bad in (5, "abc", {"a"}, {"a": 1}, [1], ["a", None], ["a", ""], [["a"]]):
    assert raises(ValueError, Basket, bad), bad
for bad in ("", 5, None, ["a"]):
    assert raises(ValueError, a.add, bad), bad
assert a.items == ("x", "y", "w")
e = Basket([])
e.add("only")
assert Basket().items == () and e.items == ("only",)
f = Basket(["k"])
assert f.copy().copy().items == ("k",)
class Fail:
    pass
assert raises(ValueError, Basket, [Fail()])''',
    solution=r'''class Basket:
    def __init__(self, items=None):
        if items is None:
            items = []
        if not isinstance(items, (list, tuple)):
            raise ValueError("items must be a list, a tuple or None")
        for item in items:
            self._check(item)
        self._items = list(items)

    @staticmethod
    def _check(item):
        if type(item) is not str or not item:
            raise ValueError("an item must be a non-empty string")

    @property
    def items(self):
        return tuple(self._items)

    def add(self, item):
        self._check(item)
        self._items.append(item)
        return self

    def copy(self):
        return Basket(self._items)

    def __len__(self):
        return len(self._items)''',
    explanation=r'''Two different traps, two different fixes. `items=None` plus `items = []` inside the body gives **each call its own list**, because a default value is evaluated once, when the function is defined, so a literal `[]` default would be shared by every basket. `list(items)` makes a **copy**, so the basket and the caller no longer hold the same object.

The `items` property returns a tuple for the same reason in reverse: handing out `self._items` would let callers edit the inside of the object. `copy()` goes through the constructor, so it gets the same checks and a fresh list for free.''',
    hints=[
        r'''Use `None` as the default and create the list inside `__init__`.''',
        r'''`list(items)` copies; `self._items = items` aliases.''',
        r'''Return `tuple(self._items)` from the property, and build `copy()` from the constructor.''',
    ],
),
P(
    slug='rapid-where-defined', title='Rapid Fire: Where Is This Attribute Defined?', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Reproduce Python\'s attribute lookup order by hand and report whether a name comes from the instance or from a class in the MRO.',
    related=[
        {'slug': 'oop-class-vs-instance-attributes', 'why': 'The shadowing trap this problem makes visible.'},
        {'slug': 'oop-multiple-inheritance-mro', 'why': 'The same walk order.'},
    ],
    statement=r'''`obj.name` first looks in the **instance**, then in each class of `type(obj).__mro__`, in order. Write `where_defined(obj, name)` that tells you where a plain attribute is found, **without** using `getattr`, `hasattr` or `dir`.

Return:

- `"instance"` if `name` is in the instance's own `__dict__`;
- otherwise the **name of the first class** in `type(obj).__mro__` whose own `__dict__` has `name`;
- otherwise `None`.

`name` must be a non-empty string, otherwise `ValueError`. Objects with no `__dict__` (for example an `int`) simply have no instance attributes; look in their classes. The object is not changed.

**Examples**

```python
class Base:  limit = 1
class Child(Base): pass
c = Child()
where_defined(c, "limit")      # 'Base'
c.limit = 5
where_defined(c, "limit")      # 'instance'  (the instance now shadows the class)
```''',
    starter=r'''def where_defined(obj, name):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Base:
    limit = 1
    color = "red"

    def run(self):
        return 1
class Mid(Base):
    color = "blue"
class Child(Mid):
    pass
c = Child()
assert where_defined(c, "limit") == "Base"
assert where_defined(c, "color") == "Mid"
assert where_defined(c, "run") == "Base"
assert where_defined(c, "missing") is None
c.limit = 5
assert where_defined(c, "limit") == "instance"
assert where_defined(c, "color") == "Mid"
assert Base.limit == 1 and Child().limit == 1
Child.limit = 9
assert where_defined(Child(), "limit") == "Child" and where_defined(c, "limit") == "instance"
class A:
    who = "A"
class B(A):
    pass
class C(A):
    who = "C"
class D(B, C):
    pass
assert where_defined(D(), "who") == "C"
assert where_defined(D(), "__init__") == "object"
assert where_defined(D(), "__module__") == "D"
assert where_defined(5, "real") == "int" and where_defined(5, "nothing") is None
assert where_defined([], "append") == "list"
class Slotted:
    __slots__ = ("x",)
    kind = "k"
s = Slotted()
assert where_defined(s, "kind") == "Slotted" and where_defined(s, "y") is None
class Plain:
    pass
p = Plain()
p.__dict__["name"] = 1
assert where_defined(p, "name") == "instance"
before = dict(vars(c))
where_defined(c, "limit")
assert vars(c) == before
for bad in ("", 5, None, ["a"]):
    assert raises(ValueError, where_defined, c, bad), bad
class Dyn:
    def __getattr__(self, name):
        return 42
assert where_defined(Dyn(), "anything") is None
class Prop:
    @property
    def size(self):
        return 3
assert where_defined(Prop(), "size") == "Prop"''',
    solution=r'''def where_defined(obj, name):
    if type(name) is not str or not name:
        raise ValueError("name must be a non-empty string")
    own = _own_dict(obj)
    if name in own:
        return "instance"
    for cls in type(obj).__mro__:
        if name in cls.__dict__:
            return cls.__name__
    return None


def _own_dict(obj):
    try:
        return object.__getattribute__(obj, "__dict__")
    except AttributeError:
        return {}''',
    explanation=r'''This is the lookup an interviewer is describing when they ask why `c.limit = 5` does not change `Base.limit`: assignment creates the name **on the instance**, and the instance is searched first, so it now shadows the class. Reading goes instance, then `type(obj).__mro__` in order (so the diamond picks `C` before `A`).

`object.__getattribute__(obj, "__dict__")` is used instead of `vars` because a class may define `__getattr__` or even `__dict__` tricks; calling the base implementation does not run user lookup hooks. Objects with `__slots__` or built-in types raise `AttributeError` there, which simply means "no instance attributes".''',
    hints=[
        r'''Check the instance dictionary first, then loop over `type(obj).__mro__`.''',
        r'''Each class has its own `__dict__`; ask whether `name in cls.__dict__`.''',
        r'''Objects without an instance `__dict__` should be treated as having an empty one.''',
    ],
),
P(
    slug='rapid-float-tolerance', title='Rapid Fire: Compare Floats Without ==', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a tolerant comparison and use it to check a total against an expected value, without comparing floats with ==.',
    related=[
        {'slug': 'equality-immutable-coordinate', 'why': 'Also about what "equal" should mean.'},
        {'slug': 'lld-hit-counter', 'why': 'Also a small checked helper.'},
    ],
    statement=r'''`0.1 + 0.2 == 0.3` is `False` in Python. Write two helpers.

`close(a, b, rel_tol=1e-9, abs_tol=0.0)` is `True` when `abs(a - b) <= max(rel_tol * max(abs(a), abs(b)), abs_tol)`.

- `a` and `b` must be `int` or `float` (not `bool`), otherwise `ValueError`; so must the tolerances, which also may not be negative or `nan`.
- `nan` is never close to anything (not even itself). `inf` is close only to the same infinity.

`total_matches(prices, expected, abs_tol=0.005)` returns `True` when `sum(prices)` is `close` to `expected` using only the **absolute** tolerance (`rel_tol=0`). `prices` must be a list or tuple of numbers, otherwise `ValueError`. An empty list sums to `0`.

**Examples**

```python
close(0.1 + 0.2, 0.3)                    # True
close(1.0, 1.001)                        # False
total_matches([19.99, 5.01, 0.1], 25.1)  # True
```''',
    starter=r'''def close(a, b, rel_tol=1e-9, abs_tol=0.0):
    ...


def total_matches(prices, expected, abs_tol=0.005):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

nan, inf = float("nan"), float("inf")
assert (0.1 + 0.2 == 0.3) is False and close(0.1 + 0.2, 0.3) is True
assert close(1.0, 1.001) is False and close(1.0, 1.001, rel_tol=0.01) is True
assert close(1.0, 1.0) is True and close(0, 0) is True and close(3, 3.0) is True
assert close(1000000.0, 1000000.5) is False and close(1000000.0, 1000000.5, rel_tol=1e-6) is True
assert close(1e-12, 2e-12) is False and close(1e-12, 2e-12, abs_tol=1e-9) is True
assert close(0.0, 1e-12) is False and close(0.0, 1e-12, abs_tol=1e-9) is True
assert close(-1.0, -1.0000000001, rel_tol=1e-6) is True and close(-1.0, 1.0, rel_tol=1e-6) is False
assert close(5, 5.0001, abs_tol=0.001) is True and close(5, 5.01, abs_tol=0.001) is False
assert close(100, 101, rel_tol=0.01) is True and close(100, 102, rel_tol=0.01) is False
assert close(100, 98, rel_tol=0.01) is False and close(98, 100, rel_tol=0.02) is True
assert close(nan, nan) is False and close(nan, 1.0) is False and close(1.0, nan) is False
assert close(inf, inf) is True and close(-inf, -inf) is True and close(inf, -inf) is False and close(inf, 1.0) is False and close(1.0, inf) is False
assert close(5.0, 5.0, rel_tol=0, abs_tol=0) is True and close(5.0, 5.0000001, rel_tol=0, abs_tol=0) is False
for bad in ("1", None, True, [1], 1 + 2j):
    assert raises(ValueError, close, bad, 1.0), bad
    assert raises(ValueError, close, 1.0, bad), bad
assert raises(ValueError, close, 1, 1, -1e-9) and raises(ValueError, close, 1, 1, 1e-9, -1.0) and raises(ValueError, close, 1, 1, nan) and raises(ValueError, close, 1, 1, 1e-9, nan) and raises(ValueError, close, 1, 1, "x") and raises(ValueError, close, 1, 1, 1e-9, None)
assert total_matches([19.99, 5.01, 0.1], 25.1) is True
assert total_matches([0.1, 0.2], 0.3) is True and total_matches([0.1, 0.2], 0.31) is False
assert total_matches([10, 20], 30) is True and total_matches([10, 20], 30.004) is True and total_matches([10, 20], 30.006) is False
assert total_matches([], 0) is True and total_matches([], 0.001) is True and total_matches([], 1) is False
assert total_matches((1.5, 2.5), 4.0) is True
assert total_matches([1000000.0], 1000000.01) is False and total_matches([1000000.0], 1000000.01, abs_tol=0.5) is True
assert total_matches([0.001], 0.0, abs_tol=0.0005) is False and total_matches([0.001], 0.0, abs_tol=0.002) is True
assert total_matches([1e9, 1.0], 1e9 + 1.0) is True
assert total_matches([1e9], 1e9 + 0.5) is False and total_matches([1e9], 1e9 + 0.5, abs_tol=1.0) is True
for bad in ("12", None, 5, {1, 2}, ["a"], [True], [None]):
    assert raises(ValueError, total_matches, bad, 1.0), bad
assert raises(ValueError, total_matches, [1], "1") and raises(ValueError, total_matches, [1], None) and raises(ValueError, total_matches, [1], 1, -0.1)''',
    solution=r'''import math


def _number(value):
    if type(value) not in (int, float):
        raise ValueError("a number is required")
    return value


def _tolerance(value):
    value = _number(value)
    if math.isnan(value) or value < 0:
        raise ValueError("a tolerance must be a number that is not negative")
    return value


def close(a, b, rel_tol=1e-9, abs_tol=0.0):
    a, b = _number(a), _number(b)
    rel_tol, abs_tol = _tolerance(rel_tol), _tolerance(abs_tol)
    if math.isnan(a) or math.isnan(b):
        return False
    if a == b:
        return True
    if math.isinf(a) or math.isinf(b):
        return False
    return abs(a - b) <= max(rel_tol * max(abs(a), abs(b)), abs_tol)


def total_matches(prices, expected, abs_tol=0.005):
    if not isinstance(prices, (list, tuple)):
        raise ValueError("prices must be a list or a tuple")
    for price in prices:
        _number(price)
    return close(sum(prices), expected, rel_tol=0, abs_tol=abs_tol)''',
    explanation=r'''Floats store binary approximations, so `0.1 + 0.2` is `0.30000000000000004`. The fix is a **tolerance**, and the formula has two parts for a reason: the *relative* part scales with the size of the numbers (a one-unit gap matters at 5 but not at a million), while the *absolute* part is the only thing that works near zero, where "relative to zero" means nothing.

Order matters in `close`: `nan` is rejected first (it is not equal to itself), then exact equality (which makes `inf == inf` true), then any remaining infinity is far from everything. For money, `total_matches` uses an absolute half-cent tolerance, because relative error on a total is the wrong question there; in a real system you would store cents as integers and not need it.''',
    hints=[
        r'''Check `nan` first, then return `True` for exactly equal values, then reject infinities.''',
        r'''The limit is `max(rel_tol * max(abs(a), abs(b)), abs_tol)`.''',
        r'''`total_matches` is `close(sum(prices), expected, rel_tol=0, abs_tol=abs_tol)` after validating.''',
    ],
),
]
