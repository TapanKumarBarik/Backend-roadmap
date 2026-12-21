# LLD 02 (OOP foundations and UML): three problems on composing behind a contract, swapping behaviour, and an owner that guards its parts.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-02-oop-foundations.py
LECTURE = 'lld/02-oop-foundations-and-uml/README.md'

PROBLEMS = [
P(
    slug='notification-dispatcher', title='Notification Dispatcher', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a Dispatcher that sends one message through every channel it holds, never stops at a failing channel, and reports which channels failed.',
    related=[
        {'slug': 'pluggable-discount', 'why': 'Also about depending on a small contract instead of a type.'},
        {'slug': 'order-with-lines', 'why': 'Also about a class that owns and protects its parts.'},
    ],
    statement=r'''A **channel** is any object with a `name` (text) and a method `send(message)` that either delivers the message or raises an error. Write a class `Dispatcher` that **has** channels (composition), and knows nothing else about them:

- `Dispatcher(channels)` takes any iterable of channels and keeps its **own copy**: adding to or removing from the list the caller passed in later must not change the dispatcher.
- `broadcast(message)` calls `send(message)` on **every** channel, in order. A channel that raises any exception must not stop the others. It returns a **list of the names** of the channels that failed, in order (an empty list when all succeeded).
- `channel_names()` returns a **tuple** of the channel names, in order.

**Examples**

```python
d = Dispatcher([email, sms, slack])
d.broadcast("shipped")      # []                 (all delivered)
d.broadcast("x" * 200)      # ['sms']            (sms refused it; email and slack still got it)
d.channel_names()           # ('email', 'sms', 'slack')
```''',
    starter=r'''class Dispatcher:
    def __init__(self, channels):
        ...

    def broadcast(self, message):
        ...

    def channel_names(self):
        ...''',
    tests=r'''class Recorder:
    def __init__(self, name, fail=False):
        self.name = name
        self.fail = fail
        self.got = []

    def send(self, message):
        self.got.append(message)
        if self.fail:
            raise RuntimeError("down")

a = Recorder("email")
b = Recorder("sms", fail=True)
c = Recorder("slack")
d = Dispatcher([a, b, c])
assert d.broadcast("hello") == ["sms"]
assert a.got == ["hello"] and b.got == ["hello"] and c.got == ["hello"]
assert d.broadcast("again") == ["sms"] and c.got == ["hello", "again"]
assert d.channel_names() == ("email", "sms", "slack") and isinstance(d.channel_names(), tuple)
ok = Dispatcher([Recorder("x"), Recorder("y")])
assert ok.broadcast("m") == []
assert Dispatcher([]).broadcast("m") == [] and Dispatcher([]).channel_names() == ()
first, second = Recorder("one", fail=True), Recorder("two", fail=True)
assert Dispatcher([first, second]).broadcast("m") == ["one", "two"]
assert second.got == ["m"]
mine = [Recorder("p")]
e = Dispatcher(mine)
mine.append(Recorder("q"))
mine.clear()
assert e.channel_names() == ("p",) and e.broadcast("m") == []
class KeyFail:
    name = "odd"
    def send(self, message):
        raise KeyError("boom")
assert Dispatcher([KeyFail(), Recorder("after")]).broadcast("m") == ["odd"]
assert Dispatcher(r for r in [Recorder("gen")]).channel_names() == ("gen",)
order = []
class Ordered:
    def __init__(self, name):
        self.name = name
    def send(self, message):
        order.append(self.name)
Dispatcher([Ordered("1"), Ordered("2"), Ordered("3")]).broadcast("m")
assert order == ["1", "2", "3"]''',
    solution=r'''class Dispatcher:
    def __init__(self, channels):
        self._channels = tuple(channels)

    def broadcast(self, message):
        failed = []
        for channel in self._channels:
            try:
                channel.send(message)
            except Exception:
                failed.append(channel.name)
        return failed

    def channel_names(self):
        return tuple(channel.name for channel in self._channels)''',
    explanation=r'''`Dispatcher` holds channels and calls `send` on each. It never asks what **kind** of channel it has, so a new channel is a new class and the dispatcher does not change: that is polymorphism plus composition instead of an `if kind == "email"` ladder.

`tuple(channels)` copies the iterable once, so later changes to the caller's list (or a one-shot generator) do not matter. The `try` is **inside** the loop, so one failing channel is isolated; putting it around the whole loop would stop at the first failure. `except Exception` catches every ordinary error type, not just `RuntimeError`.''',
    hints=[
        r'''Copy the channels into a tuple in `__init__`. That also works for a generator.''',
        r'''The `try`/`except` goes **inside** the `for` loop, around one `send`.''',
        r'''Collect `channel.name` in the `except` block and return the list at the end.''',
    ],
),
P(
    slug='pluggable-discount', title='Pluggable Discount', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a Cart that works with any discount object through one method, and three discounts, so a new discount never changes the Cart.',
    related=[
        {'slug': 'notification-dispatcher', 'why': 'Also about holding a collaborator behind a small contract.'},
        {'slug': 'order-with-lines', 'why': 'Also about a class that guards its own state.'},
    ],
    statement=r'''Prices are whole cents. A **discount** is any object with a method `apply(total)` that takes a total in cents and returns the new total in cents. Write:

- `NoDiscount`: `apply(total)` returns the total unchanged.
- `PercentOff(percent)`: `percent` is a whole number from 0 to 100, otherwise raise `ValueError`. `apply(total)` returns `total * (100 - percent) // 100`.
- `FlatOff(cents)`: `cents` must be a whole number of at least 0, otherwise raise `ValueError`. `apply(total)` returns `total - cents`, but never less than 0.
- `Cart(discount=None)`: holds a discount (`NoDiscount()` when none is given). `add(price)` adds a price (a whole number of at least 0, otherwise `ValueError`). `subtotal` is a **property**: the sum of the prices. `total()` returns the discount applied to the subtotal.

`Cart` must work with **any** object that has `apply`, including ones you did not write; it must not check what type the discount is.

**Examples**

```python
cart = Cart(PercentOff(10))
cart.add(1000)
cart.add(500)
cart.subtotal      # 1500
cart.total()       # 1350
Cart(FlatOff(2000)).total()    # 0
```''',
    starter=r'''class NoDiscount:
    def apply(self, total):
        ...


class PercentOff:
    def __init__(self, percent):
        ...

    def apply(self, total):
        ...


class FlatOff:
    def __init__(self, cents):
        ...

    def apply(self, total):
        ...


class Cart:
    def __init__(self, discount=None):
        ...

    def add(self, price):
        ...

    @property
    def subtotal(self):
        ...

    def total(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert NoDiscount().apply(1234) == 1234
assert PercentOff(10).apply(1500) == 1350 and PercentOff(0).apply(999) == 999 and PercentOff(100).apply(999) == 0
assert PercentOff(33).apply(100) == 67 and PercentOff(50).apply(101) == 50
assert raises(ValueError, PercentOff, 101) and raises(ValueError, PercentOff, -1) and raises(ValueError, PercentOff, 10.5)
assert FlatOff(200).apply(1000) == 800 and FlatOff(2000).apply(1000) == 0 and FlatOff(0).apply(5) == 5
assert raises(ValueError, FlatOff, -1) and raises(ValueError, FlatOff, 2.5)
cart = Cart(PercentOff(10))
cart.add(1000)
cart.add(500)
assert cart.subtotal == 1500 and cart.total() == 1350
assert Cart().total() == 0 and Cart().subtotal == 0
plain = Cart()
plain.add(250)
assert plain.total() == 250
assert Cart(FlatOff(2000)).total() == 0
fo = Cart(FlatOff(300))
fo.add(1000)
assert fo.total() == 700 and fo.subtotal == 1000
assert raises(ValueError, plain.add, -1) and raises(ValueError, plain.add, 1.5) and plain.subtotal == 250
assert raises(AttributeError, setattr, plain, "subtotal", 5)
class RoundDown10:
    def apply(self, total):
        return total // 10 * 10
r = Cart(RoundDown10())
r.add(1234)
assert r.total() == 1230
class Spy:
    def __init__(self):
        self.seen = []
    def apply(self, total):
        self.seen.append(total)
        return total
spy = Spy()
sc = Cart(spy)
sc.add(10)
sc.add(20)
assert sc.total() == 30 and spy.seen == [30]
c1, c2 = Cart(), Cart()
c1.add(100)
assert c2.subtotal == 0 and c1.subtotal == 100
assert raises(ValueError, Cart(NoDiscount()).add, -5)''',
    solution=r'''def _whole(value, low, high=None):
    return type(value) is int and value >= low and (high is None or value <= high)


class NoDiscount:
    def apply(self, total):
        return total


class PercentOff:
    def __init__(self, percent):
        if not _whole(percent, 0, 100):
            raise ValueError("percent must be a whole number from 0 to 100")
        self._percent = percent

    def apply(self, total):
        return total * (100 - self._percent) // 100


class FlatOff:
    def __init__(self, cents):
        if not _whole(cents, 0):
            raise ValueError("cents must be a whole number of at least 0")
        self._cents = cents

    def apply(self, total):
        return max(0, total - self._cents)


class Cart:
    def __init__(self, discount=None):
        self._discount = discount if discount is not None else NoDiscount()
        self._prices = []

    def add(self, price):
        if not _whole(price, 0):
            raise ValueError("a price is a whole number of cents, at least 0")
        self._prices.append(price)

    @property
    def subtotal(self):
        return sum(self._prices)

    def total(self):
        return self._discount.apply(self.subtotal)''',
    explanation=r'''`Cart` knows exactly one thing about its discount: it has `apply(total)`. It never says `isinstance(discount, PercentOff)`, so `RoundDown10` (written by someone else, later) works without touching `Cart`. That is the open/closed idea: new behaviour is a new class.

The default `NoDiscount()` is created per cart in `__init__` rather than as a default argument value, and it replaces an `if discount is None` check in `total()`: the "no discount" case is just another object with the same method. `type(value) is int` rejects floats (and `True`), as the statement says "whole number".''',
    hints=[
        r'''`Cart.total` should be one line: ask the discount to apply itself to the subtotal.''',
        r'''Make "no discount" an object (`NoDiscount`) so `Cart` never needs an `if`.''',
        r'''For percent, use integer arithmetic exactly as written: `total * (100 - percent) // 100`.''',
    ],
),
P(
    slug='order-with-lines', title='Order with Lines', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write an Order that owns its lines (composition): it creates them, validates them, hands out copies only, and locks itself once confirmed.',
    related=[
        {'slug': 'notification-dispatcher', 'why': 'Also about a class working through a small interface.'},
        {'slug': 'pluggable-discount', 'why': 'Also about cents and a class that guards its state.'},
    ],
    statement=r'''In the diagram `Order "1" *-- "1..*" OrderLine`, an order **owns** its lines: it creates them, and nobody outside can edit them. Write `Order` with:

- `add_line(name, price, qty)`: `name` is non-empty text, `price` a whole number of cents of at least 0, `qty` a whole number of at least 1; otherwise `ValueError`. Adding a name that is already in the order raises `ValueError` too.
- `remove_line(name)`: removes that line, or raises `KeyError` if there is no such line.
- `lines()` returns a **tuple** of `(name, price, qty)` tuples in the order they were added (a copy; changing it never changes the order).
- `total()` returns the sum of `price * qty`.
- `confirm()`: raises `ValueError` if there are **no lines** (an order needs at least one). After a successful `confirm`, `is_confirmed` is `True` and `add_line` and `remove_line` raise `ValueError`.
- `is_confirmed` is a read-only property (starts `False`). A call that raises changes nothing.

**Examples**

```python
order = Order()
order.add_line("pen", 150, 4)
order.add_line("book", 1200, 1)
order.total()       # 1800
order.confirm()
order.add_line("bag", 900, 1)    # raises ValueError: already confirmed
```''',
    starter=r'''class Order:
    def __init__(self):
        ...

    @property
    def is_confirmed(self):
        ...

    def add_line(self, name, price, qty):
        ...

    def remove_line(self, name):
        ...

    def lines(self):
        ...

    def total(self):
        ...

    def confirm(self):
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
assert o.lines() == () and o.total() == 0 and o.is_confirmed is False
o.add_line("pen", 150, 4)
o.add_line("book", 1200, 1)
assert o.lines() == (("pen", 150, 4), ("book", 1200, 1)) and o.total() == 1800
assert raises(ValueError, o.add_line, "pen", 100, 1) and o.lines() == (("pen", 150, 4), ("book", 1200, 1))
assert raises(ValueError, o.add_line, "", 100, 1) and raises(ValueError, o.add_line, 5, 100, 1)
assert raises(ValueError, o.add_line, "x", -1, 1) and raises(ValueError, o.add_line, "x", 1.5, 1)
assert raises(ValueError, o.add_line, "x", 100, 0) and raises(ValueError, o.add_line, "x", 100, 1.5)
assert len(o.lines()) == 2
o.add_line("gift", 0, 1)
assert o.total() == 1800 and len(o.lines()) == 3
snap = o.lines()
o.remove_line("gift")
assert len(snap) == 3 and len(o.lines()) == 2 and isinstance(snap, tuple)
assert raises(KeyError, o.remove_line, "gift") and len(o.lines()) == 2
assert raises(AttributeError, setattr, o, "is_confirmed", True) and o.is_confirmed is False
assert isinstance(o.lines()[0], tuple)
o.confirm()
assert o.is_confirmed is True
assert raises(ValueError, o.add_line, "bag", 900, 1) and raises(ValueError, o.remove_line, "pen")
assert o.lines() == (("pen", 150, 4), ("book", 1200, 1)) and o.total() == 1800
empty = Order()
assert raises(ValueError, empty.confirm) and empty.is_confirmed is False
empty.add_line("a", 1, 1)
empty.confirm()
assert empty.is_confirmed is True
other = Order()
assert other.lines() == () and other.is_confirmed is False
single = Order()
single.add_line("a", 5, 3)
single.remove_line("a")
assert raises(ValueError, single.confirm)
assert single.total() == 0''',
    solution=r'''class Order:
    def __init__(self):
        self._lines = {}
        self._confirmed = False

    @property
    def is_confirmed(self):
        return self._confirmed

    def _require_open(self):
        if self._confirmed:
            raise ValueError("the order is already confirmed")

    def add_line(self, name, price, qty):
        self._require_open()
        if not isinstance(name, str) or not name.strip():
            raise ValueError("name is required")
        if type(price) is not int or price < 0:
            raise ValueError("price is a whole number of cents, at least 0")
        if type(qty) is not int or qty < 1:
            raise ValueError("qty is a whole number, at least 1")
        if name in self._lines:
            raise ValueError("that line is already in the order")
        self._lines[name] = (name, price, qty)

    def remove_line(self, name):
        self._require_open()
        if name not in self._lines:
            raise KeyError(name)
        del self._lines[name]

    def lines(self):
        return tuple(self._lines.values())

    def total(self):
        return sum(price * qty for _, price, qty in self._lines.values())

    def confirm(self):
        self._require_open()
        if not self._lines:
            raise ValueError("an order needs at least one line")
        self._confirmed = True''',
    explanation=r'''The order **creates** the lines itself from plain values (`add_line(name, price, qty)`), keeps them private, and only ever hands out a tuple of tuples, so nobody outside can edit a line or sneak one in. That ownership is what the filled diamond in `Order *-- OrderLine` means.

Every rule is checked **before** the change, so a refused call leaves the order untouched, and the "already confirmed" rule is written once in `_require_open` and used by every mutator. A dictionary keyed by name keeps lines in insertion order and makes the duplicate check and `remove_line` one lookup each.''',
    hints=[
        r'''Keep the lines in a private dictionary keyed by name; a dictionary remembers insertion order.''',
        r'''Write one helper that raises when the order is confirmed, and call it first in `add_line`, `remove_line` and `confirm`.''',
        r'''`lines()` should return `tuple(...)` of the stored tuples, never the dictionary itself.''',
    ],
),
]
