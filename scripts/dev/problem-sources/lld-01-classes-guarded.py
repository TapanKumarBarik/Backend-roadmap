# LLD 01 (Classes, objects and OOP building blocks): three problems on one door per change, valid-on-construction, and state transitions.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-01-classes-guarded.py
LECTURE = 'lld/01-classes-objects-and-oop-building-blocks/README.md'

PROBLEMS = [
P(
    slug='guarded-locker', title='Guarded Locker', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a Locker class whose items can only change through put and take, whose failed calls change nothing, and whose contents are handed out as a snapshot.',
    related=[
        {'slug': 'strict-percentage', 'why': 'Also about an object that is valid from the first line.'},
        {'slug': 'order-status-door', 'why': 'Also about changing state only through methods that check the rules.'},
    ],
    statement=r'''A locker room keeps a small number of items. Write a class `Locker` with these rules:

- `Locker(capacity)` makes an empty locker. `capacity` must be a whole number of at least 1, otherwise raise `ValueError`.
- `put(item)` adds an item. It raises `ValueError` if the locker is full, or if the same item is already inside.
- `take(item)` removes the item and returns it. It raises `KeyError` if the item is not inside.
- `count` is a **property** (read only): how many items are inside.
- `items()` returns a **tuple** of the items in the order they were put in. It is a snapshot: changing or keeping it never affects the locker.
- A call that raises an error **changes nothing**.

**Examples**

```python
locker = Locker(2)
locker.put("bag")
locker.put("coat")
locker.count          # 2
locker.items()        # ('bag', 'coat')
locker.take("bag")    # 'bag'
locker.items()        # ('coat',)
```''',
    starter=r'''class Locker:
    def __init__(self, capacity):
        ...

    @property
    def count(self):
        ...

    def put(self, item):
        ...

    def take(self, item):
        ...

    def items(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

locker = Locker(2)
assert locker.count == 0 and locker.items() == ()
locker.put("bag")
locker.put("coat")
assert locker.count == 2 and locker.items() == ("bag", "coat")
assert raises(ValueError, locker.put, "hat")
assert locker.count == 2 and locker.items() == ("bag", "coat")
assert locker.take("bag") == "bag"
assert locker.items() == ("coat",) and locker.count == 1
assert raises(KeyError, locker.take, "bag")
assert locker.items() == ("coat",)
assert raises(ValueError, locker.put, "coat")
assert locker.count == 1
locker.put("bag")
assert locker.items() == ("coat", "bag")
snap = locker.items()
assert locker.take("coat") == "coat"
assert snap == ("coat", "bag") and isinstance(snap, tuple) and locker.items() == ("bag",)
locker.put("coat")
assert locker.count == 2
assert isinstance(locker.items(), tuple)
assert raises(AttributeError, setattr, locker, "count", 5)
assert locker.count == 2
assert raises(ValueError, Locker, 0) and raises(ValueError, Locker, -3) and raises(ValueError, Locker, 1.5) and raises(ValueError, Locker, "2")
one = Locker(1)
one.put(7)
assert raises(ValueError, one.put, 8) and one.items() == (7,)
assert one.take(7) == 7 and one.count == 0
one.put(8)
assert one.items() == (8,)
other = Locker(1)
other.put("solo")
assert one.items() == (8,) and other.items() == ("solo",)''',
    solution=r'''class Locker:
    def __init__(self, capacity):
        if type(capacity) is not int or capacity < 1:
            raise ValueError("capacity must be a whole number of at least 1")
        self._capacity = capacity
        self._items = []

    @property
    def count(self):
        return len(self._items)

    def put(self, item):
        if len(self._items) >= self._capacity:
            raise ValueError("the locker is full")
        if item in self._items:
            raise ValueError("already inside")
        self._items.append(item)

    def take(self, item):
        if item not in self._items:
            raise KeyError(item)
        self._items.remove(item)
        return item

    def items(self):
        return tuple(self._items)''',
    explanation=r'''The list is private (`_items`), so the only doors are `put` and `take`, and each one **checks first and changes second**. That order is what makes a failed call leave the locker untouched: the `raise` happens before the `append` or `remove`.

`count` is a read-only property: assigning to it raises `AttributeError`, so nobody can say `locker.count = 5`. `items()` returns `tuple(self._items)`, a copy, so a caller who holds the result cannot change the locker, and the locker changing later does not change what they hold. Returning `self._items` itself would let anyone append past the capacity check.''',
    hints=[
        r'''Keep the items in a list that starts with an underscore, and never return that list itself.''',
        r'''In `put` and `take`, do every check and `raise` before you change the list.''',
        r'''`@property` with no setter is read only. `tuple(self._items)` is a copy.''',
    ],
),
P(
    slug='strict-percentage', title='Strict Percentage', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a Percentage class that cannot be built with a value outside 0 to 100, offers a named factory, and returns a new object instead of changing itself.',
    related=[
        {'slug': 'guarded-locker', 'why': 'Also about checks that happen before any change.'},
        {'slug': 'order-status-door', 'why': 'Also about rules that live inside the class.'},
    ],
    statement=r'''A `Percentage` is a number from 0 to 100. Write the class so that **an invalid one can never exist**:

- `Percentage(value)` accepts an `int` or `float` from 0 to 100 inclusive and stores it as `value` (read only). Anything else raises `ValueError`: a number out of range, a `bool`, or a non-number such as a string.
- `Percentage.from_fraction(f)` is a **class method** that builds one from a fraction between 0 and 1: `from_fraction(0.25).value == 25`. It follows the same rules (a fraction outside 0 to 1 raises `ValueError`).
- `plus(points)` returns a **new** `Percentage` with `points` added, and **never changes** the original. If the result would pass 100 or go below 0, raise `ValueError`.
- Two percentages with the same value are equal (`==`), and they can be put in a set.
- `str(p)` gives `"25%"` for `25`, and `"12.5%"` for `12.5`.

**Examples**

```python
p = Percentage(40)
q = p.plus(10)
p.value, q.value                # (40, 50)
Percentage.from_fraction(0.5)   # 50%
Percentage(40) == Percentage(40.0)   # True
```''',
    starter=r'''class Percentage:
    def __init__(self, value):
        ...

    @property
    def value(self):
        ...

    @classmethod
    def from_fraction(cls, fraction):
        ...

    def plus(self, points):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

p = Percentage(40)
q = p.plus(10)
assert p.value == 40 and q.value == 50
assert q is not p
assert Percentage(0).value == 0 and Percentage(100).value == 100
assert Percentage(12.5).value == 12.5
assert raises(ValueError, Percentage, 101) and raises(ValueError, Percentage, -1) and raises(ValueError, Percentage, 100.5)
assert raises(ValueError, Percentage, "50") and raises(ValueError, Percentage, None) and raises(ValueError, Percentage, True)
assert raises(AttributeError, setattr, p, "value", 60) and p.value == 40
assert Percentage.from_fraction(0.25).value == 25
assert Percentage.from_fraction(0).value == 0 and Percentage.from_fraction(1).value == 100
assert raises(ValueError, Percentage.from_fraction, 1.5) and raises(ValueError, Percentage.from_fraction, 2.0) and raises(ValueError, Percentage.from_fraction, -0.1)
assert isinstance(Percentage.from_fraction(0.5), Percentage)
assert Percentage(60).plus(40).value == 100 and Percentage(10).plus(-10).value == 0
assert raises(ValueError, Percentage(60).plus, 41) and raises(ValueError, Percentage(5).plus, -6)
assert Percentage(40) == Percentage(40.0) and Percentage(40) != Percentage(41)
assert len({Percentage(40), Percentage(40), Percentage(50)}) == 2
assert Percentage(40) != 40
assert str(Percentage(25)) == "25%" and str(Percentage(12.5)) == "12.5%" and str(Percentage(25.0)) == "25%"
assert str(Percentage.from_fraction(0.5)) == "50%"
assert p.value == 40''',
    solution=r'''class Percentage:
    def __init__(self, value):
        if type(value) not in (int, float) or not 0 <= value <= 100:
            raise ValueError("a percentage is a number from 0 to 100")
        self._value = value

    @property
    def value(self):
        return self._value

    @classmethod
    def from_fraction(cls, fraction):
        if type(fraction) not in (int, float) or not 0 <= fraction <= 1:
            raise ValueError("a fraction is a number from 0 to 1")
        return cls(fraction * 100)

    def plus(self, points):
        return Percentage(self._value + points)

    def __eq__(self, other):
        return isinstance(other, Percentage) and self._value == other._value

    def __hash__(self):
        return hash(self._value)

    def __str__(self):
        number = int(self._value) if self._value == int(self._value) else self._value
        return f"{number}%"''',
    explanation=r'''All the checking lives in `__init__`, so there is no way to hold an invalid `Percentage`: even `plus` and `from_fraction` go through the constructor, and the constructor raises.

`type(value) not in (int, float)` rejects strings, `None` and also `True`, because `type(True)` is `bool`, not `int` (`isinstance(True, int)` would let it through). The value has no setter, so it cannot change after construction; `plus` returns a new object instead, which is why the original stays at 40.

Equal values must be equal objects: `__eq__` compares the value, and `__hash__` hashes the value, so two `Percentage(40)` count once in a set. `0.25 * 100` is exactly `25.0`, and `str` prints it as `25%`.''',
    hints=[
        r'''Do every check inside `__init__`, and let `plus` and `from_fraction` build the result with the constructor.''',
        r'''`type(True)` is `bool`, so `type(value) in (int, float)` rejects it while `isinstance(value, int)` would not.''',
        r'''Defining `__eq__` removes the default hash. Add `__hash__` too, based on the value.''',
    ],
),
P(
    slug='order-status-door', title='Order Status Door', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Replace a status setter with ship, deliver and cancel methods that only allow the legal moves.',
    related=[
        {'slug': 'guarded-locker', 'why': 'Also about changing state only through checked methods.'},
        {'slug': 'strict-percentage', 'why': 'Also about rules that cannot be bypassed from outside.'},
    ],
    statement=r'''An `Order` starts as `"placed"`. Write the class so the status can only change through these methods, and only along the legal moves:

- `ship()`: `placed` becomes `shipped`.
- `deliver()`: `shipped` becomes `delivered`.
- `cancel()`: `placed` becomes `cancelled`. A shipped or delivered order **cannot** be cancelled.
- Any other call (for example `ship()` on a shipped order, or anything on a cancelled order) raises `ValueError` and leaves the status as it was.
- `status` is a read-only property.
- `history` is a property returning a **tuple** of every status the order has had, starting with `"placed"`.

**Examples**

```python
order = Order()
order.ship()
order.status      # 'shipped'
order.history     # ('placed', 'shipped')
order.cancel()    # raises ValueError: too late
```''',
    starter=r'''class Order:
    def __init__(self):
        ...

    @property
    def status(self):
        ...

    @property
    def history(self):
        ...

    def ship(self):
        ...

    def deliver(self):
        ...

    def cancel(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

o = Order()
assert o.status == "placed" and o.history == ("placed",)
o.ship()
assert o.status == "shipped" and o.history == ("placed", "shipped")
assert raises(ValueError, o.ship) and o.status == "shipped"
assert raises(ValueError, o.cancel) and o.status == "shipped" and o.history == ("placed", "shipped")
o.deliver()
assert o.status == "delivered" and o.history == ("placed", "shipped", "delivered")
assert raises(ValueError, o.deliver) and raises(ValueError, o.ship) and raises(ValueError, o.cancel)
assert o.status == "delivered" and len(o.history) == 3
c = Order()
c.cancel()
assert c.status == "cancelled" and c.history == ("placed", "cancelled")
assert raises(ValueError, c.ship) and raises(ValueError, c.deliver) and raises(ValueError, c.cancel)
assert c.status == "cancelled" and len(c.history) == 2
d = Order()
assert raises(ValueError, d.deliver) and d.status == "placed" and d.history == ("placed",)
assert raises(AttributeError, setattr, d, "status", "delivered") and d.status == "placed"
assert isinstance(d.history, tuple)
e = Order()
e.ship()
assert Order().status == "placed" and e.status == "shipped"
h = e.history
e.deliver()
assert h == ("placed", "shipped") and e.history == ("placed", "shipped", "delivered")''',
    solution=r'''class Order:
    def __init__(self):
        self._status = "placed"
        self._history = ["placed"]

    @property
    def status(self):
        return self._status

    @property
    def history(self):
        return tuple(self._history)

    def _move(self, expected, new):
        if self._status != expected:
            raise ValueError(f"cannot go to {new} from {self._status}")
        self._status = new
        self._history.append(new)

    def ship(self):
        self._move("placed", "shipped")

    def deliver(self):
        self._move("shipped", "delivered")

    def cancel(self):
        self._move("placed", "cancelled")''',
    explanation=r'''There is no setter, so there is no way to jump from `placed` to `delivered`. Each method names one legal move, and the one helper `_move` checks the current status **before** changing anything, so an illegal call raises and leaves both `status` and `history` as they were.

Cancelling is allowed only from `placed`, which is the whole rule "you cannot cancel after it ships", written in one place. `history` returns a tuple copy, so a caller cannot rewrite the past. If the moves grow, the same idea becomes a table of legal moves or the State pattern.''',
    hints=[
        r'''Keep `_status` private and give it no setter.''',
        r'''Write one helper that checks the current status first, then changes it. All three methods can call it.''',
        r'''Return `tuple(self._history)` so the caller gets a copy.''',
    ],
),
]
