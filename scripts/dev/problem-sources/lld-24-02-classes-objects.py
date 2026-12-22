# LLD 24.2 (Classes, objects, constructors and object lifetime): three problems on separate state, valid-at-birth objects and releasing resources.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-24-02-classes-objects.py
LECTURE = 'lld/24-oop-interview-questions/02-classes-objects-constructors-and-lifetime/README.md'

PROBLEMS = [
P(
    slug='objects-separate-carts', title='Objects: Carts That Do Not Share', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a Cart whose items belong to each cart, with a class-level counter that only counts carts that were really created.',
    related=[
        {'slug': 'oop-class-vs-instance-attributes', 'why': 'Also about what is shared and what is per object.'},
        {'slug': 'shopping-cart', 'why': 'Also a cart with lines and totals.'},
    ],
    statement=r'''The classic bug is a list written in the class body: every cart then shares it. Write a cart where state belongs to the object.

- `Cart(owner)`: `owner` must be a non-empty string (after `strip()`), otherwise `ValueError`. The class has a counter `Cart.created` that goes up by one for every cart that is **successfully** created (a refused constructor call does not count).
- `owner` is a read-only property.
- `add(sku, qty=1)`: `sku` is a non-empty string, `qty` a whole number of at least 1, otherwise `ValueError`. Adding the same sku again adds to its quantity.
- `items` (a property) returns a **new dict** `{sku: qty}` each time; changing it must not change the cart.
- `count()` returns the total quantity.
- `merge(other)` adds everything from another `Cart` into this one, leaves `other` unchanged and returns `self`. Merging with something that is not a `Cart` raises `TypeError`; merging a cart with itself raises `ValueError`.

**Examples**

```python
a, b = Cart("ann"), Cart("bob")
a.add("pen", 2)
b.items            # {}   (bob's cart is not ann's cart)
b.add("pen")
a.merge(b).count() # 3
```''',
    starter=r'''class Cart:
    created = 0

    def __init__(self, owner):
        ...

    @property
    def owner(self):
        ...

    def add(self, sku, qty=1):
        ...

    @property
    def items(self):
        ...

    def count(self):
        ...

    def merge(self, other):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

before = Cart.created
a, b = Cart("ann"), Cart("bob")
assert Cart.created == before + 2
assert a.owner == "ann" and b.owner == "bob" and raises(AttributeError, setattr, a, 'owner', 'x')
a.add("pen", 2)
assert a.items == {"pen": 2} and b.items == {} and a.count() == 2 and b.count() == 0
a.add("pen")
a.add("ink", 5)
assert a.items == {"pen": 3, "ink": 5} and a.count() == 8
view = a.items
view["pen"] = 999
view["new"] = 1
assert a.items == {"pen": 3, "ink": 5}
b.add("pen")
b.add("cap", 4)
result = a.merge(b)
assert result is a and a.items == {"pen": 4, "ink": 5, "cap": 4} and a.count() == 13
assert b.items == {"pen": 1, "cap": 4}
c = Cart("cy")
assert Cart.created == before + 3
assert raises(ValueError, Cart, "") and raises(ValueError, Cart, "  ") and raises(ValueError, Cart, 5) and raises(ValueError, Cart, None)
assert Cart.created == before + 3
assert raises(ValueError, c.add, "", 1) and raises(ValueError, c.add, "pen", 0) and raises(ValueError, c.add, "pen", -1) and raises(ValueError, c.add, "pen", 1.5) and raises(ValueError, c.add, "pen", True) and raises(ValueError, c.add, 7, 1)
assert c.items == {}
assert raises(TypeError, c.merge, {"pen": 1}) and raises(TypeError, c.merge, None)
assert raises(ValueError, c.merge, c)
c.add("x")
assert c.merge(Cart("empty")).items == {"x": 1}
d = Cart("dee")
assert d.items == {} and d.count() == 0''',
    solution=r'''class Cart:
    created = 0

    def __init__(self, owner):
        if type(owner) is not str or not owner.strip():
            raise ValueError("owner must be a non-empty string")
        self._owner = owner
        self._items = {}
        Cart.created += 1

    @property
    def owner(self):
        return self._owner

    def add(self, sku, qty=1):
        if type(sku) is not str or not sku.strip():
            raise ValueError("sku must be a non-empty string")
        if type(qty) is not int or qty < 1:
            raise ValueError("qty must be a whole number of at least 1")
        self._items[sku] = self._items.get(sku, 0) + qty

    @property
    def items(self):
        return dict(self._items)

    def count(self):
        return sum(self._items.values())

    def merge(self, other):
        if not isinstance(other, Cart):
            raise TypeError("can only merge another Cart")
        if other is self:
            raise ValueError("a cart cannot be merged with itself")
        for sku, qty in other._items.items():
            self.add(sku, qty)
        return self''',
    explanation=r'''`self._items = {}` is created inside `__init__`, so every cart gets its **own** dict. The only value that is meant to be shared, the counter, is the one written in the class body (`created = 0`) and changed through the class name (`Cart.created += 1`). The increment is the **last** line of `__init__`, after every check, so a refused constructor call does not count.

`items` returns `dict(self._items)`: a copy, so a caller who edits what they were given does not edit the cart. `merge` reads the other cart without changing it, and refuses itself, because adding a cart to itself while walking its own dict would double the quantities.''',
    hints=[
        r'''Create the dict in `__init__`, never in the class body.''',
        r'''Put `Cart.created += 1` after the validation so refused carts are not counted.''',
        r'''Return `dict(self._items)` from the property so callers get a copy.''',
    ],
),
P(
    slug='objects-valid-temperature', title='Objects: Valid From the First Moment', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a Temperature that cannot be created below absolute zero, with a classmethod factory that also works for subclasses.',
    related=[
        {'slug': 'strict-percentage', 'why': 'Also an object that refuses a bad value when it is created.'},
        {'slug': 'oop-rectangle-basics', 'why': 'Also a small class with a constructor and methods.'},
    ],
    statement=r'''An object should be valid **before anyone else can hold it**. Write a temperature that refuses impossible values in its constructor.

- `Temperature(celsius)`: `celsius` is an `int` or `float` (not a `bool`) that is **at least** `-273.15`, otherwise `ValueError`. It is stored as a `float`.
- `celsius` is a read-only property. `kelvin` is a read-only property: `celsius + 273.15`, rounded to 2 decimals.
- `to_fahrenheit()` returns `celsius * 9 / 5 + 32`.
- `Temperature.from_fahrenheit(f)` is a **class method**: it takes an `int` or `float` (not a `bool`, otherwise `ValueError`), converts it with `(f - 32) * 5 / 9` and returns an instance **of the class it was called on** (so `Reading.from_fahrenheit(32)` on a subclass `Reading` gives a `Reading`). A value below absolute zero is refused by the constructor.

**Examples**

```python
Temperature(100).kelvin            # 373.15
Temperature(100).to_fahrenheit()   # 212.0
Temperature.from_fahrenheit(32).celsius   # 0.0
Temperature(-300)                  # ValueError
```''',
    starter=r'''class Temperature:
    def __init__(self, celsius):
        ...

    @property
    def celsius(self):
        ...

    @property
    def kelvin(self):
        ...

    def to_fahrenheit(self):
        ...

    @classmethod
    def from_fahrenheit(cls, f):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

t = Temperature(100)
assert t.celsius == 100.0 and type(t.celsius) is float
assert t.kelvin == 373.15 and t.to_fahrenheit() == 212.0
assert Temperature(0).kelvin == 273.15 and Temperature(0).to_fahrenheit() == 32.0
assert Temperature(-273.15).kelvin == 0.0
assert Temperature(37.5).celsius == 37.5
assert Temperature(0.2).kelvin == 273.35 and Temperature(-10.3).kelvin == 262.85
assert raises(ValueError, Temperature, -273.16) and raises(ValueError, Temperature, -300) and raises(ValueError, Temperature, "20") and raises(ValueError, Temperature, None) and raises(ValueError, Temperature, True)
assert raises(AttributeError, setattr, t, 'celsius', 5) and raises(AttributeError, setattr, t, 'kelvin', 5)
f = Temperature.from_fahrenheit(32)
assert type(f) is Temperature and f.celsius == 0.0
assert Temperature.from_fahrenheit(212).celsius == 100.0 and Temperature.from_fahrenheit(-40).celsius == -40.0
class Reading(Temperature):
    pass
r = Reading.from_fahrenheit(212)
assert type(r) is Reading and r.celsius == 100.0
assert raises(ValueError, Temperature.from_fahrenheit, -500) and raises(ValueError, Temperature.from_fahrenheit, "32") and raises(ValueError, Temperature.from_fahrenheit, True)
assert Temperature.from_fahrenheit(-459.67).celsius < -273.14
assert Temperature(25).to_fahrenheit() == 77.0''',
    solution=r'''def _number(value):
    return type(value) in (int, float)


class Temperature:
    def __init__(self, celsius):
        if not _number(celsius) or celsius < -273.15:
            raise ValueError("celsius must be a number of at least -273.15")
        self._celsius = float(celsius)

    @property
    def celsius(self):
        return self._celsius

    @property
    def kelvin(self):
        return round(self._celsius + 273.15, 2)

    def to_fahrenheit(self):
        return self._celsius * 9 / 5 + 32

    @classmethod
    def from_fahrenheit(cls, f):
        if not _number(f):
            raise ValueError("f must be a number")
        return cls((f - 32) * 5 / 9)''',
    explanation=r'''All the checking is in `__init__`, so there is **no way to hold a `Temperature` below absolute zero**: the constructor raises before the object exists. `from_fahrenheit` does not repeat the rule; it builds the answer and passes it to the constructor, so the one rule still guards both ways in.

`cls(...)` instead of `Temperature(...)` is what makes the factory work for subclasses: `Reading.from_fahrenheit(32)` calls `Reading(...)`. `type(value) in (int, float)` refuses `True` as well, because `type(True)` is `bool`.''',
    hints=[
        r'''Use `type(value) in (int, float)` to refuse a `bool` too.''',
        r'''A property with no setter is read-only.''',
        r'''In the class method, return `cls(...)`, not `Temperature(...)`.''',
    ],
),
P(
    slug='objects-release-resource', title='Objects: Always Release the Resource', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a resource that works in a with-block and is closed on every path, including an exception, without closing twice.',
    related=[
        {'slug': 'lld-object-pool', 'why': 'Also about borrowing and always giving back.'},
        {'slug': 'lld-timeout-connection-pool', 'why': 'Also about releasing a connection.'},
    ],
    statement=r'''The garbage collector frees memory, not files or sockets. Write a resource that you release yourself, and that is released even when the code inside the `with` fails. It writes what happens into a list so the tests can see it.

- `Resource(log, name)`: `log` must be a `list` and `name` a non-empty string, otherwise `ValueError`.
- `with Resource(log, "db") as r:` opens it: it appends `"open db"` to the log and sets `is_open` (a read-only property) to `True`. Entering a resource that is already open **or already closed** raises `RuntimeError`.
- `use(what)` appends `"db <what>"` to the log. If the resource is not open it raises `ValueError`.
- Leaving the `with` block closes it: it appends `"close db"` and `is_open` becomes `False`. This happens when the block ends normally **and** when it raises; an exception from the block must **not** be swallowed.
- `close()` can also be called by hand; closing a resource that is not open does nothing (no log line), so closing twice logs once.

**Examples**

```python
log = []
with Resource(log, "db") as r:
    r.use("query")
log        # ['open db', 'db query', 'close db']
```''',
    starter=r'''class Resource:
    def __init__(self, log, name):
        ...

    @property
    def is_open(self):
        ...

    def __enter__(self):
        ...

    def use(self, what):
        ...

    def close(self):
        ...

    def __exit__(self, exc_type, exc, tb):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

log = []
r = Resource(log, "db")
assert r.is_open is False and log == []
with r as got:
    assert got is r and r.is_open is True
    r.use("query")
assert log == ["open db", "db query", "close db"] and r.is_open is False
assert raises(ValueError, r.use, "late")
assert raises(RuntimeError, r.__enter__)
log2 = []
boom = Resource(log2, "f")
try:
    with boom:
        boom.use("a")
        raise KeyError("bad")
except KeyError:
    caught = True
else:
    caught = False
assert caught is True and log2 == ["open f", "f a", "close f"] and boom.is_open is False
log3 = []
x = Resource(log3, "x")
x.close()
assert log3 == []
with x:
    x.close()
    x.close()
assert log3 == ["open x", "close x"]
log4 = []
with Resource(log4, "a") as a:
    with Resource(log4, "b") as b:
        b.use("1")
    a.use("2")
assert log4 == ["open a", "open b", "b 1", "close b", "a 2", "close a"]
fresh = Resource([], "z")
assert raises(ValueError, fresh.use, "x")
assert raises(ValueError, Resource, "not a list", "n") and raises(ValueError, Resource, [], "") and raises(ValueError, Resource, [], "  ") and raises(ValueError, Resource, [], 5)
again = Resource([], "y")
with again:
    assert raises(RuntimeError, again.__enter__)
assert again.is_open is False
assert raises(AttributeError, setattr, again, 'is_open', True)''',
    solution=r'''class Resource:
    def __init__(self, log, name):
        if type(log) is not list:
            raise ValueError("log must be a list")
        if type(name) is not str or not name.strip():
            raise ValueError("name must be a non-empty string")
        self._log = log
        self._name = name
        self._open = False
        self._closed = False

    @property
    def is_open(self):
        return self._open

    def __enter__(self):
        if self._open or self._closed:
            raise RuntimeError("a resource can be opened once")
        self._open = True
        self._log.append(f"open {self._name}")
        return self

    def use(self, what):
        if not self._open:
            raise ValueError("the resource is not open")
        self._log.append(f"{self._name} {what}")

    def close(self):
        if not self._open:
            return
        self._open = False
        self._closed = True
        self._log.append(f"close {self._name}")

    def __exit__(self, exc_type, exc, tb):
        self.close()
        return False''',
    explanation=r'''`__exit__` runs when the block ends **either way**, and it calls `close()`, so there is no path that leaves the resource open. It returns `False`, which tells Python to **re-raise** the exception: a `with` block must not hide errors.

`close()` checks `self._open` first, so closing twice (by hand and then by the block) logs once. The `_closed` flag is what stops a resource from being reused after it was released.''',
    hints=[
        r'''`__exit__` should call `self.close()` and return `False` so an exception still propagates.''',
        r'''`close()` should do nothing when the resource is not open.''',
        r'''Keep a second flag (closed) so entering a closed resource is refused.''',
    ],
),
]
