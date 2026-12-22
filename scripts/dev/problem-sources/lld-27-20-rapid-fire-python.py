# LLD 27.20 (Rapid-Fire Python): the classic one-liner traps, each turned into code you have to get right: mutable defaults and copies, closures, and the data model (eq, hash, ordering, sum).
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-20-rapid-fire-python.py
LECTURE = 'lld/27-python-interview/20-rapid-fire-python/README.md'

PROBLEMS = [
P(
    slug='rf-defaults-and-copies', title='Rapid Fire: Mutable Defaults, Aliases and Copies', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Fix the three traps behind half of all Python screens: the shared default list, the caller\'s list that you kept by reference, and the copy that is not deep enough.',
    related=[
        {'slug': 'python-list-and-slicing-ops', 'why': 'Slicing makes copies too.'},
        {'slug': 'count-distinct-objects', 'why': 'Which names point at the same object.'},
    ],
    statement=r'''Write `append_to` and the class `Inventory`.

**`append_to(item, bucket=None)`** appends `item` to `bucket` and returns the bucket. If no bucket is given it starts a **new** empty list, so two calls without a bucket never share one (the classic `bucket=[]` trap). A bucket that is not a list or `None` raises `TypeError`.

**`Inventory(stock=None)`** keeps a dict `{name: [lot numbers]}`.

- `stock` is `None` (an empty inventory) or a dict from `str` names to **lists of ints**; anything else raises `TypeError`. The inventory keeps its **own deep copy**: later changes to the dict or lists the caller passed in must not change it.
- `add(name, lot)` appends an `int` lot (not a `bool`) to the list of `name`, creating the list when needed. A wrong type raises `TypeError`.
- `lots(name)` returns a **copy** of the list for `name` (an empty list for an unknown name); changing it does not change the inventory.
- `snapshot()` returns a **deep copy** of the whole dict: changing a list inside the snapshot does not change the inventory.
- `copy()` returns a new `Inventory` that shares nothing with this one.
- `==` compares the contents of two inventories (`Inventory == other type` is not equal and must not raise). An inventory is mutable, so it must **not** be hashable (`hash(inv)` raises `TypeError`).
- `repr(inv)` is `Inventory({'a': [1, 2]})` (names in the order they were first added).''',
    starter=r'''def append_to(item, bucket=None):
    ...


class Inventory:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

first = append_to(1)
second = append_to(2)
assert first == [1] and second == [2] and first is not second
mine = []
assert append_to("x", mine) is mine and mine == ["x"]
assert append_to("y", mine) == ["x", "y"]
assert append_to(3) == [3]
assert raises(TypeError, append_to, 1, "text") and raises(TypeError, append_to, 1, (1,)) and raises(TypeError, append_to, 1, {})
assert append_to.__defaults__ == (None,)
inv = Inventory()
assert inv.snapshot() == {} and inv.lots("a") == [] and repr(inv) == "Inventory({})"
inv.add("a", 1)
inv.add("a", 2)
inv.add("b", 7)
assert inv.lots("a") == [1, 2] and inv.lots("b") == [7] and inv.lots("zzz") == []
assert repr(inv) == "Inventory({'a': [1, 2], 'b': [7]})"
other = Inventory()
assert other.lots("a") == [] and other.snapshot() == {}
source = {"a": [1, 2]}
made = Inventory(source)
source["a"].append(99)
source["b"] = [5]
assert made.snapshot() == {"a": [1, 2]}
made.add("a", 3)
assert source == {"a": [1, 2, 99], "b": [5]}
got = inv.lots("a")
got.append(500)
assert inv.lots("a") == [1, 2]
snap = inv.snapshot()
snap["a"].append(600)
snap["new"] = [1]
assert inv.snapshot() == {"a": [1, 2], "b": [7]}
clone = inv.copy()
assert clone == inv and clone is not inv
clone.add("a", 3)
assert inv.lots("a") == [1, 2] and clone.lots("a") == [1, 2, 3] and clone != inv
assert Inventory({"a": [1]}) == Inventory({"a": [1]}) and Inventory({"a": [1]}) != Inventory({"a": [2]})
assert Inventory() == Inventory() and Inventory() != Inventory({"a": []})
assert (Inventory() == {}) is False and (Inventory() == None) is False and (Inventory() != 5) is True
assert raises(TypeError, hash, Inventory())
assert raises(TypeError, set, [Inventory()])
for bad in ([], [("a", [1])], {"a": 1}, {"a": [1.5]}, {"a": [True]}, {1: [1]}, {"a": (1,)}, "stock"):
    assert raises(TypeError, Inventory, bad), bad
assert raises(TypeError, inv.add, "a", "1") and raises(TypeError, inv.add, "a", True) and raises(TypeError, inv.add, 5, 1)
assert raises(TypeError, inv.add, "a", None) and inv.lots("a") == [1, 2]''',
    solution=r'''import copy


def append_to(item, bucket=None):
    if bucket is None:
        bucket = []
    elif type(bucket) is not list:
        raise TypeError("bucket must be a list or None")
    bucket.append(item)
    return bucket


class Inventory:
    __hash__ = None

    def __init__(self, stock=None):
        if stock is None:
            stock = {}
        if type(stock) is not dict or not all(
            type(name) is str and type(lots) is list and all(type(lot) is int for lot in lots)
            for name, lots in stock.items()
        ):
            raise TypeError("stock must map names to lists of ints")
        self._stock = copy.deepcopy(stock)

    def add(self, name, lot):
        if type(name) is not str or type(lot) is not int:
            raise TypeError("name must be a str and lot an int")
        self._stock.setdefault(name, []).append(lot)

    def lots(self, name):
        return list(self._stock.get(name, []))

    def snapshot(self):
        return copy.deepcopy(self._stock)

    def copy(self):
        return Inventory(self._stock)

    def __eq__(self, other):
        if not isinstance(other, Inventory):
            return NotImplemented
        return self._stock == other._stock

    def __repr__(self):
        return f"Inventory({self._stock!r})"''',
    explanation=r'''All three traps are one fact: a name is a label on an object, and objects can be shared. A default value is evaluated **once**, when `def` runs, so `bucket=[]` is one list for every call; `None` plus "create inside" gives each call its own. Storing the caller's list keeps their object, so their later edits leak in; copying at the boundary stops that, and a **deep** copy is needed because a shallow one still shares the inner lists. Defining `__eq__` makes Python set `__hash__` to `None`, and we say so explicitly because equal mutable objects must not be dictionary keys. Returning `NotImplemented` for a foreign type lets Python fall back to "not equal" instead of raising.''',
    hints=[
        r'''`None` as the default, then `bucket = []` inside the function.''',
        r'''Copy at the boundary with `copy.deepcopy` in `__init__`, `snapshot` and (through `Inventory(self._stock)`) `copy`.''',
        r'''Return `NotImplemented` from `__eq__` for other types; set `__hash__ = None`.''',
    ],
),
P(
    slug='rf-closure-factories', title='Rapid Fire: Closures, Late Binding and nonlocal', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write four small function factories that get the late-binding loop trap, nonlocal state, composition and call-once caching right.',
    related=[
        {'slug': 'python-tuples-and-unpacking', 'why': 'More small Python traps.'},
        {'slug': 'python-dict-grouping-and-counter', 'why': 'Another rapid-fire style exercise.'},
    ],
    statement=r'''Write four functions.

**`make_multipliers(factors)`** returns a list of functions, one per factor, where the `i`-th function multiplies its argument by `factors[i]`. They must **not** all use the last factor (the late-binding loop trap). `factors` must be a list or tuple of numbers (`bool` not accepted), else `TypeError`.

**`make_counter(start=0, step=1)`** returns a function `counter()` that returns the current value and then moves on by `step`: the first call returns `start`. The function also has an attribute `counter.reset()` that goes back to `start`. Two counters never share state. `start` and `step` must be `int`s (`bool` not accepted), else `TypeError`; `step` of 0 raises `ValueError`.

**`compose(*fns)`** returns a function that applies the functions **left to right**: `compose(f, g)(x)` is `g(f(x))`. `compose()` returns the identity function. The returned function accepts one argument. A non-callable raises `TypeError` when `compose` is called.

**`once(fn)`** returns a function that calls `fn` the first time with the given arguments and then always returns that same first result, ignoring later arguments (a result of `None` counts as a result). If the first call raises, nothing is cached and the next call tries again. It keeps the `__name__` of `fn`. A non-callable raises `TypeError`.''',
    starter=r'''def make_multipliers(factors):
    ...


def make_counter(start=0, step=1):
    ...


def compose(*fns):
    ...


def once(fn):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

fs = make_multipliers([2, 3, 10])
assert [f(5) for f in fs] == [10, 15, 50] and [f(1.5) for f in fs] == [3.0, 4.5, 15.0]
assert len(fs) == 3 and fs[0] is not fs[1]
assert make_multipliers([]) == [] and make_multipliers((4,))[0](2) == 8
assert [f(2) for f in make_multipliers([0.5, -1])] == [1.0, -2]
for bad in ("23", 5, None, [1, "2"], [True], [None], {1, 2}):
    assert raises(TypeError, make_multipliers, bad), bad
c = make_counter()
assert [c(), c(), c()] == [0, 1, 2]
c.reset()
assert c() == 0 and c() == 1
d = make_counter(10, 5)
assert [d(), d(), d()] == [10, 15, 20] and c() == 2
d.reset()
assert d() == 10
down = make_counter(3, -1)
assert [down(), down(), down()] == [3, 2, 1]
a, b = make_counter(), make_counter()
a()
a()
assert b() == 0 and a() == 2
assert make_counter(step=2)() == 0 and make_counter(start=7)() == 7
for call in ((1.5,), (0, 0.5), ("1",), (None,), (True,), (0, True)):
    assert raises(TypeError, make_counter, *call), call
assert raises(ValueError, make_counter, 0, 0)
double = lambda x: x * 2
inc = lambda x: x + 1
assert compose(double, inc)(5) == 11 and compose(inc, double)(5) == 12
assert compose(inc, inc, inc)(0) == 3 and compose(str, len)(12345) == 5
assert compose()(7) == 7 and compose()("same") == "same" and compose(double)(4) == 8
assert compose(str.strip, str.upper, str.split)("  a b ") == ["A", "B"]
assert raises(TypeError, compose, double, 5) and raises(TypeError, compose, "f") and raises(TypeError, compose, None)
calls = []
def expensive(x, y=0):
    """Compute once."""
    calls.append((x, y))
    return x + y
cached = once(expensive)
assert calls == []
assert cached(1, y=2) == 3 and cached(100) == 3 and cached(5, y=5) == 3
assert calls == [(1, 2)]
assert cached.__name__ == "expensive"
seen = []
def returns_none():
    seen.append(1)
    return None
n = once(returns_none)
assert n() is None and n() is None and seen == [1]
state = {"fail": True}
def flaky():
    if state["fail"]:
        raise RuntimeError("first call fails")
    return "fine"
f1 = once(flaky)
assert raises(RuntimeError, f1)
state["fail"] = False
assert f1() == "fine"
state["fail"] = True
assert f1() == "fine"
g, h = once(expensive), once(expensive)
assert g(1) == 1 and h(2) == 2
assert raises(TypeError, once, 5) and raises(TypeError, once, None)''',
    solution=r'''import functools


def _number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _plain_int(value):
    return type(value) is int


def make_multipliers(factors):
    if type(factors) not in (list, tuple) or not all(_number(f) for f in factors):
        raise TypeError("factors must be a list or tuple of numbers")
    return [(lambda x, factor=factor: x * factor) for factor in factors]


def make_counter(start=0, step=1):
    if not _plain_int(start) or not _plain_int(step):
        raise TypeError("start and step must be ints")
    if step == 0:
        raise ValueError("step must not be 0")
    value = start

    def counter():
        nonlocal value
        current = value
        value += step
        return current

    def reset():
        nonlocal value
        value = start

    counter.reset = reset
    return counter


def compose(*fns):
    if not all(callable(fn) for fn in fns):
        raise TypeError("compose needs callables")

    def composed(x):
        for fn in fns:
            x = fn(x)
        return x
    return composed


def once(fn):
    if not callable(fn):
        raise TypeError("once needs a callable")
    done = False
    result = None

    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        nonlocal done, result
        if not done:
            result = fn(*args, **kwargs)
            done = True
        return result
    return wrapper''',
    explanation=r'''A closure captures **variables**, not values: all lambdas made in a loop look up the same `factor` when they are called, after the loop has ended. Binding the current value as a default argument (`factor=factor`) freezes it per function; a helper function that takes the value as a parameter works too. `nonlocal` lets the inner function rebind the outer variable, which is how `counter` and `once` keep state without a class. Because each call to the factory creates new variables, two counters do not interfere. In `once`, the flag is set only after the call succeeds, so an exception is not cached.''',
    hints=[
        r'''`lambda x, factor=factor: x * factor` captures the current value of `factor`.''',
        r'''Use `nonlocal` in the inner function to update the variable of the outer one.''',
        r'''In `once`, set the "done" flag after the call returns, so a failure is retried.''',
    ],
),
P(
    slug='rf-money-data-model', title='Rapid Fire: A Money Value Object (eq, hash, order, sum)', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Use the data model properly: equal objects hash equal, ordering works for sorted and max, sum() works through __radd__, and mixing currencies fails loudly.',
    related=[
        {'slug': 'python-dict-grouping-and-counter', 'why': 'Hashable keys and grouping.'},
        {'slug': 'python-sets-and-permissions', 'why': 'Equal objects collapse in a set.'},
    ],
    statement=r'''Write `Money(cents, currency)`, an **immutable value object**.

- `cents` must be an `int` (not a `bool`), else `TypeError`. `currency` must be a string of exactly three upper-case ASCII letters, else `ValueError` (a non-string raises `TypeError`). Both are readable as `cents` and `currency`.
- It cannot be changed: assigning to any attribute (existing or new) raises `AttributeError`.
- `==` is true for the same cents **and** currency. Compared with another type it is false and must not raise. Equal objects have equal hashes, so they collapse in a `set` and work as dict keys.
- Ordering (`<`, `<=`, `>`, `>=`) compares cents and works for `sorted`, `min`, `max`. Different currencies raise `ValueError`. Comparing with another type raises `TypeError` (what Python does when you return `NotImplemented`).
- `a + b` adds two `Money` of the same currency (`ValueError` otherwise) and returns a new `Money`. `sum([m1, m2, m3])` must work (it starts from `0`), and `sum([])` is `0`. Adding anything else raises `TypeError`.
- `m * n` and `n * m` with an `int` `n` (not a `bool`) multiply the cents; any other type raises `TypeError`.
- `bool(m)` is false only for zero cents.
- `repr(m)` is `Money(1050, 'EUR')`; `str(m)` is `10.50 EUR` (cents divided by 100 with two decimals; for negative amounts the sign goes first: `-0.05 EUR`).''',
    starter=r'''class Money:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

m = Money(1050, "EUR")
assert m.cents == 1050 and m.currency == "EUR"
assert repr(m) == "Money(1050, 'EUR')" and str(m) == "10.50 EUR"
assert str(Money(5, "USD")) == "0.05 USD" and str(Money(0, "USD")) == "0.00 USD" and str(Money(100, "GBP")) == "1.00 GBP"
assert str(Money(-5, "USD")) == "-0.05 USD" and str(Money(-1050, "EUR")) == "-10.50 EUR" and str(Money(-100, "USD")) == "-1.00 USD"
for name, value in (("cents", 1), ("currency", "USD"), ("extra", 5)):
    assert raises(AttributeError, setattr, m, name, value), name
assert raises(AttributeError, setattr, m, "_cents", 5) and raises(AttributeError, setattr, m, "_currency", "USD")
assert m.cents == 1050 and m.currency == "EUR"
assert Money(100, "EUR") == Money(100, "EUR") and Money(100, "EUR") != Money(101, "EUR") and Money(100, "EUR") != Money(100, "USD")
assert (m == 1050) is False and (m == "10.50 EUR") is False and (m == None) is False and (m != (1050, "EUR")) is True
assert hash(Money(100, "EUR")) == hash(Money(100, "EUR"))
assert len({Money(100, "EUR"), Money(100, "EUR"), Money(100, "USD")}) == 2
assert {Money(1, "EUR"): "one"}[Money(1, "EUR")] == "one"
assert Money(1, "EUR") < Money(2, "EUR") and Money(2, "EUR") > Money(1, "EUR")
assert Money(2, "EUR") <= Money(2, "EUR") and Money(2, "EUR") >= Money(2, "EUR")
assert not Money(2, "EUR") < Money(2, "EUR") and not Money(1, "EUR") > Money(2, "EUR")
prices = [Money(300, "EUR"), Money(100, "EUR"), Money(200, "EUR")]
assert sorted(prices) == [Money(100, "EUR"), Money(200, "EUR"), Money(300, "EUR")]
assert min(prices) == Money(100, "EUR") and max(prices) == Money(300, "EUR")
assert raises(ValueError, lambda: Money(1, "EUR") < Money(1, "USD"))
assert raises(ValueError, lambda: Money(1, "EUR") >= Money(1, "USD"))
assert raises(TypeError, lambda: Money(1, "EUR") < 5) and raises(TypeError, lambda: 5 < Money(1, "EUR"))
assert raises(TypeError, lambda: Money(1, "EUR") <= "1") and raises(TypeError, lambda: Money(1, "EUR") > None)
total = Money(100, "EUR") + Money(250, "EUR")
assert total == Money(350, "EUR")
a = Money(100, "EUR")
b = a + Money(1, "EUR")
assert a == Money(100, "EUR") and b == Money(101, "EUR")
assert raises(ValueError, lambda: Money(1, "EUR") + Money(1, "USD"))
assert raises(TypeError, lambda: Money(1, "EUR") + 5) and raises(TypeError, lambda: Money(1, "EUR") + "x") and raises(TypeError, lambda: Money(1, "EUR") + None)
assert sum(prices) == Money(600, "EUR") and sum([Money(5, "USD")]) == Money(5, "USD") and sum([]) == 0
assert raises(ValueError, sum, [Money(1, "EUR"), Money(1, "USD")])
assert raises(TypeError, lambda: 5 + Money(1, "EUR")) and raises(TypeError, lambda: 1.5 + Money(1, "EUR")) and raises(TypeError, lambda: 0.0 + Money(1, "EUR"))
assert Money(25, "EUR") * 3 == Money(75, "EUR") and 3 * Money(25, "EUR") == Money(75, "EUR") and Money(25, "EUR") * 0 == Money(0, "EUR")
assert Money(25, "EUR") * -2 == Money(-50, "EUR")
for bad in (1.5, "2", None, True, Money(1, "EUR")):
    assert raises(TypeError, lambda bad=bad: Money(1, "EUR") * bad), bad
    assert raises(TypeError, lambda bad=bad: bad * Money(1, "EUR")), bad
assert bool(Money(0, "EUR")) is False and bool(Money(1, "EUR")) is True and bool(Money(-1, "EUR")) is True
for bad in (1.5, "100", None, True, [1]):
    assert raises(TypeError, Money, bad, "EUR"), bad
for bad in ("eur", "EURO", "EU", "", "E1R", "\u00c9UR", "EU R"):
    assert raises(ValueError, Money, 1, bad), bad
for bad in (None, 978, b"EUR"):
    assert raises(TypeError, Money, 1, bad), bad''',
    solution=r'''class Money:
    __slots__ = ("_cents", "_currency")

    def __init__(self, cents, currency):
        if type(cents) is not int:
            raise TypeError("cents must be an int")
        if type(currency) is not str:
            raise TypeError("currency must be a str")
        if len(currency) != 3 or not all("A" <= ch <= "Z" for ch in currency):
            raise ValueError("currency must be three capital letters")
        object.__setattr__(self, "_cents", cents)
        object.__setattr__(self, "_currency", currency)

    @property
    def cents(self):
        return self._cents

    @property
    def currency(self):
        return self._currency

    def __setattr__(self, name, value):
        raise AttributeError("Money cannot be changed")

    def __eq__(self, other):
        if not isinstance(other, Money):
            return NotImplemented
        return (self._cents, self._currency) == (other._cents, other._currency)

    def __hash__(self):
        return hash((self._cents, self._currency))

    def _compare(self, other):
        if not isinstance(other, Money):
            return None
        if other._currency != self._currency:
            raise ValueError("cannot compare different currencies")
        return other._cents

    def __lt__(self, other):
        cents = self._compare(other)
        return NotImplemented if cents is None else self._cents < cents

    def __le__(self, other):
        cents = self._compare(other)
        return NotImplemented if cents is None else self._cents <= cents

    def __gt__(self, other):
        cents = self._compare(other)
        return NotImplemented if cents is None else self._cents > cents

    def __ge__(self, other):
        cents = self._compare(other)
        return NotImplemented if cents is None else self._cents >= cents

    def __add__(self, other):
        if not isinstance(other, Money):
            return NotImplemented
        if other._currency != self._currency:
            raise ValueError("cannot add different currencies")
        return Money(self._cents + other._cents, self._currency)

    def __radd__(self, other):
        if type(other) is int and other == 0:
            return self
        return NotImplemented

    def __mul__(self, other):
        if type(other) is not int:
            return NotImplemented
        return Money(self._cents * other, self._currency)

    __rmul__ = __mul__

    def __bool__(self):
        return self._cents != 0

    def __repr__(self):
        return f"Money({self._cents}, {self._currency!r})"

    def __str__(self):
        sign = "-" if self._cents < 0 else ""
        whole, part = divmod(abs(self._cents), 100)
        return f"{sign}{whole}.{part:02d} {self._currency}"''',
    explanation=r'''Each interview one-liner shows up here. `__eq__` and `__hash__` must agree, or equal objects land in different set buckets. Returning `NotImplemented` (not raising, not returning `False`) lets Python try the reflected operation and finally raise `TypeError` for ordering, or answer "not equal" for `==`. `sum()` starts from the integer `0`, so `0 + m` calls `m.__radd__(0)`; accepting exactly that case makes `sum` work without accepting arbitrary numbers. `__slots__` plus a `__setattr__` that always raises makes the object immutable, which is what makes it safe to hash. Formatting uses `divmod` on the absolute value, so `-5` cents is `-0.05` and not `-1.95`.''',
    hints=[
        r'''Return `NotImplemented` for other types in `__eq__`, the ordering methods, `__add__` and `__mul__`.''',
        r'''`sum` starts with `0`: handle exactly `0 + money` in `__radd__`.''',
        r'''For the string, format `divmod(abs(cents), 100)` and put the sign in front yourself.''',
    ],
),
]
