# LLD 29.1 (Invariants and access control): a stock whose rule always holds, a decorator that rolls an object back when a method would break its rule, and a PIN lock that never shows its secret.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-29-01-invariants-and-access-control.py
LECTURE = 'lld/29-oop-pillar-1-encapsulation/01-invariants-and-access-control/README.md'

PROBLEMS = [
P(
    slug='enc-stock-reservations', title='Encapsulation: Stock That Cannot Over-Reserve', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a Stock class whose rule 0 <= reserved <= on_hand holds after every call, with read-only properties and no way to write the numbers directly.',
    related=[
        {'slug': 'oop-wallet-encapsulation', 'why': 'The one-number version of the same idea.'},
        {'slug': 'lld-inventory-reservations', 'why': 'Reservations with expiry, one step further.'},
    ],
    statement=r'''Write the class `Stock`. Its **invariant** is `0 <= reserved <= on_hand`, and it must hold after every call, including calls that fail.

- `Stock(on_hand)`: `on_hand` must be an `int` that is `>= 0` (a `bool` is not allowed), else `ValueError`. Nothing is reserved at first.
- Read-only properties: `on_hand`, `reserved` and `available` (which is `on_hand - reserved`). Assigning to any of them raises `AttributeError`.
- `reserve(n)`: puts `n` units aside. Returns `True` when there was room and `False` when there was not (nothing changes in that case).
- `release(n)`: gives `n` reserved units back. Releasing more than is reserved raises `ValueError`.
- `ship(n)`: the reserved units leave the shop: both `reserved` and `on_hand` go down by `n`. Shipping more than is reserved raises `ValueError`.
- `restock(n)`: `on_hand` goes up by `n`.

In all four methods `n` must be an `int` that is `>= 1` (no `bool`), else `ValueError`, and a failed call changes nothing. `repr(stock)` is `Stock(on_hand=5, reserved=3)`.

**Examples**

```python
s = Stock(5)
s.reserve(3), s.reserve(3), s.reserved     # (True, False, 3)
s.reserved = 99                            # AttributeError
```''',
    starter=r'''class Stock:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

s = Stock(5)
assert s.on_hand == 5 and s.reserved == 0 and s.available == 5
assert s.reserve(3) is True and s.reserve(3) is False and s.reserved == 3 and s.available == 2
assert s.reserve(2) is True and s.reserved == 5 and s.available == 0 and s.reserve(1) is False
assert raises(AttributeError, setattr, s, "reserved", 99) and raises(AttributeError, setattr, s, "on_hand", 1) and raises(AttributeError, setattr, s, "available", 1)
assert s.reserved == 5 and s.on_hand == 5
s.release(2)
assert s.reserved == 3 and s.available == 2 and s.on_hand == 5
assert raises(ValueError, s.release, 4) and s.reserved == 3
s.release(3)
assert s.reserved == 0
t = Stock(10)
t.reserve(6)
t.ship(4)
assert t.on_hand == 6 and t.reserved == 2 and t.available == 4
assert raises(ValueError, t.ship, 3) and t.on_hand == 6 and t.reserved == 2
t.ship(2)
assert t.on_hand == 4 and t.reserved == 0
t.restock(6)
assert t.on_hand == 10 and t.available == 10
assert Stock(0).reserve(1) is False and Stock(0).available == 0
u = Stock(3)
assert u.reserve(3) is True and u.reserve(1) is False
assert repr(Stock(5)) == "Stock(on_hand=5, reserved=0)"
u.restock(1)
assert repr(u) == "Stock(on_hand=4, reserved=3)"
for bad in (-1, 1.5, "5", None, True):
    assert raises(ValueError, Stock, bad), bad
w = Stock(5)
w.reserve(2)
for method in (w.reserve, w.release, w.ship, w.restock):
    for bad in (0, -1, 1.5, "1", None, True):
        assert raises(ValueError, method, bad), (method, bad)
assert w.on_hand == 5 and w.reserved == 2
import random
rng = random.Random(7)
x = Stock(8)
for _ in range(300):
    op = rng.choice(["reserve", "release", "ship", "restock"])
    n = rng.randint(1, 5)
    try:
        getattr(x, op)(n)
    except ValueError:
        pass
    assert 0 <= x.reserved <= x.on_hand and x.available == x.on_hand - x.reserved''',
    solution=r'''def _positive(n):
    if type(n) is not int or n < 1:
        raise ValueError("n must be a whole number, 1 or more")


class Stock:
    def __init__(self, on_hand):
        if type(on_hand) is not int or on_hand < 0:
            raise ValueError("on_hand must be a whole number, 0 or more")
        self._on_hand = on_hand
        self._reserved = 0

    @property
    def on_hand(self):
        return self._on_hand

    @property
    def reserved(self):
        return self._reserved

    @property
    def available(self):
        return self._on_hand - self._reserved

    def reserve(self, n):
        _positive(n)
        if n > self.available:
            return False
        self._reserved += n
        return True

    def release(self, n):
        _positive(n)
        if n > self._reserved:
            raise ValueError("cannot release more than is reserved")
        self._reserved -= n

    def ship(self, n):
        _positive(n)
        if n > self._reserved:
            raise ValueError("cannot ship more than is reserved")
        self._reserved -= n
        self._on_hand -= n

    def restock(self, n):
        _positive(n)
        self._on_hand += n

    def __repr__(self):
        return f"Stock(on_hand={self._on_hand}, reserved={self._reserved})"''',
    explanation=r'''The invariant `0 <= reserved <= on_hand` is protected by a **door**: the numbers live in `_on_hand` and `_reserved`, the properties only read them, and four methods are the only way to change them. Each method **checks first and changes second**, so a refused or invalid call leaves the object untouched. That is the difference from the lesson's unprotected `Stock`, where `s.reserved = 99` just worked.

`reserve` refuses with `False` when there is not enough room because "not enough stock" is a normal business answer; `release` and `ship` raise `ValueError` for more than is reserved because that is a caller bug. `ship` lowers both numbers together, so the rule still holds (`reserved - n <= on_hand - n`). The long random loop at the end of the tests checks the invariant after hundreds of calls, which is how you test a rule that must hold *always*.''',
    hints=[
        r'''Keep the numbers in `_on_hand` and `_reserved`, and expose them with read-only `@property` methods.''',
        r'''In every method, validate `n` and compare it with the limit before you change anything.''',
        r'''`ship` must lower `_reserved` and `_on_hand` by the same amount, or the rule breaks.''',
    ],
),
P(
    slug='enc-invariant-guard', title='Encapsulation: A Decorator That Rolls Back Broken State', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write keeps_invariant(check): a method decorator that restores the object when a method raises or leaves a rule broken, so no caller ever sees half-changed state.',
    related=[
        {'slug': 'python-decorators-and-closures', 'why': 'How a decorator that takes an argument is built.'},
        {'slug': 'lld-kv-transactions', 'why': 'Rollback of a whole store, one level up.'},
    ],
    statement=r'''Write `InvariantError` and the decorator factory `keeps_invariant(check)`.

```python
class Account:
    def __init__(self):
        self.balance = 10
        self.history = []

    @keeps_invariant(lambda self: self.balance >= 0)
    def withdraw(self, amount):
        self.balance -= amount
        self.history.append(amount)
        return self.balance
```

- `InvariantError` is a subclass of `ValueError`.
- `keeps_invariant(check)`: `check` must be callable, else `TypeError` (raised right away, when the decorator is created). It returns a decorator for **methods**.
- A decorated method, when called, first takes a **snapshot** of the object's attributes (a deep copy of `self.__dict__`, so a list or dict inside is copied too), then runs the method with all its arguments and returns its result.
- If the method **raises**, the object is restored from the snapshot and the same exception is re-raised.
- If the method returns but `check(self)` is falsy, the object is restored and `InvariantError` is raised. If `check` is truthy, nothing else happens.
- The restore replaces the attributes in `self.__dict__` with the snapshot's, and an attribute the method added is removed. The method keeps its `__name__` and `__doc__`.

**Examples**

```python
a = Account()
a.withdraw(4)       # 6
a.withdraw(50)      # InvariantError; a.balance is still 6, a.history is still [4]
```''',
    starter=r'''class InvariantError(ValueError):
    ...


def keeps_invariant(check):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Account:
    def __init__(self):
        self.balance = 10
        self.history = []

    @keeps_invariant(lambda self: self.balance >= 0)
    def withdraw(self, amount):
        "Take money out."
        self.balance -= amount
        self.history.append(amount)
        return self.balance

    @keeps_invariant(lambda self: self.balance >= 0)
    def risky(self, amount):
        self.history.append(("risky", amount))
        self.balance -= amount
        if amount == 3:
            raise KeyError("boom")
        return "done"

    @keeps_invariant(lambda self: self.balance >= 0)
    def add_note(self, text, urgent=False):
        self.note = (text, urgent)
        return self

    @keeps_invariant(lambda self: len(self.history) <= 2)
    def log(self, item):
        self.history.append(item)

assert issubclass(InvariantError, ValueError)
a = Account()
assert a.withdraw(4) == 6 and a.balance == 6 and a.history == [4]
assert raises(InvariantError, a.withdraw, 50)
assert a.balance == 6 and a.history == [4]
assert a.withdraw(6) == 0 and a.balance == 0 and a.history == [4, 6]
assert raises(InvariantError, a.withdraw, 1) and a.balance == 0 and a.history == [4, 6]
assert raises(ValueError, a.withdraw, 1)
b = Account()
assert b.risky(2) == "done" and b.balance == 8 and b.history == [("risky", 2)]
assert raises(KeyError, b.risky, 3)
assert b.balance == 8 and b.history == [("risky", 2)]
assert raises(InvariantError, b.risky, 100)
assert b.balance == 8 and b.history == [("risky", 2)]
try:
    b.risky(3)
except KeyError as error:
    assert error.args == ("boom",)
else:
    raise AssertionError("no error")
c = Account()
c.withdraw(1)
assert c.history == [1] and c.balance == 9
d = Account()
assert d.add_note("hi", urgent=True) is d and d.note == ("hi", True)
e = Account()
e.log("x")
e.log("y")
assert raises(InvariantError, e.log, "z") and e.history == ["x", "y"]
class Rich:
    def __init__(self):
        self.items = [1]
    @keeps_invariant(lambda self: self.items)
    def empty(self):
        self.items = []
        return "x"
r = Rich()
assert raises(InvariantError, r.empty) and r.items == [1]
class Strict:
    def __init__(self):
        self.items = []
    @keeps_invariant(lambda self: not any(i < 0 for i in self.items))
    def add(self, *values):
        for v in values:
            self.items.append(v)
        self.extra = True
s = Strict()
s.add(1, 2)
assert s.items == [1, 2] and s.extra is True
assert raises(InvariantError, s.add, 3, -4)
assert s.items == [1, 2] and s.extra is True
t = Strict()
assert raises(InvariantError, t.add, -1) and t.items == [] and "extra" not in vars(t)
assert Account.withdraw.__name__ == "withdraw" and Account.withdraw.__doc__ == "Take money out."
for bad in (None, 5, "x", [lambda s: True]):
    assert raises(TypeError, keeps_invariant, bad), bad
calls = []
class Probe:
    def __init__(self):
        self.n = 0
    @keeps_invariant(lambda self: calls.append(self.n) or True)
    def bump(self):
        self.n += 1
p = Probe()
p.bump()
p.bump()
assert calls == [1, 2] and p.n == 2''',
    solution=r'''import copy
import functools


class InvariantError(ValueError):
    pass


def keeps_invariant(check):
    if not callable(check):
        raise TypeError("check must be callable")

    def decorator(method):
        @functools.wraps(method)
        def wrapper(self, *args, **kwargs):
            snapshot = copy.deepcopy(self.__dict__)
            try:
                result = method(self, *args, **kwargs)
            except BaseException:
                _restore(self, snapshot)
                raise
            if not check(self):
                _restore(self, snapshot)
                raise InvariantError(f"{method.__name__} would break the invariant")
            return result

        return wrapper

    return decorator


def _restore(obj, snapshot):
    obj.__dict__.clear()
    obj.__dict__.update(snapshot)''',
    explanation=r'''Encapsulation says an object must be valid from creation to the end; this decorator gives that promise to **any** method without repeating the code. It works in three steps: snapshot, run, judge. The snapshot is a `copy.deepcopy` of `__dict__`: a shallow copy would hold the *same* `history` list, which the method has already changed, so rolling back would restore nothing (the test with `history == [4]` fails with a shallow copy). Restoring with `clear()` then `update()` also removes an attribute the method added, such as `extra`.

Both failure paths restore: an exception from the method (the original exception is re-raised with a bare `raise`, so its type and arguments are intact) and a falsy `check`. The factory-and-decorator shape (`keeps_invariant(check)` returns `decorator`, which returns `wrapper`) is the standard way to give a decorator an argument, and `functools.wraps` keeps the name and the doc string. The cost is a deep copy on every call, so this suits small objects and rules that are expensive to get wrong.''',
    hints=[
        r'''Three nested functions: `keeps_invariant(check)` returns `decorator(method)`, which returns `wrapper(self, *args, **kwargs)`.''',
        r'''Take `copy.deepcopy(self.__dict__)` before the call; a shallow copy would share the same inner list.''',
        r'''To restore, call `self.__dict__.clear()` and then `self.__dict__.update(snapshot)`; in `except`, restore and use a bare `raise`.''',
    ],
),
P(
    slug='enc-pin-lock', title='Encapsulation: A PIN Lock That Never Shows Its PIN', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Hide a secret and a failure counter behind methods: read-only status properties, a lock after three wrong tries, and a repr that leaks nothing.',
    related=[
        {'slug': 'guarded-locker', 'why': 'A locker that only its methods can change.'},
        {'slug': 'strict-percentage', 'why': 'Refusing bad values at the door.'},
    ],
    statement=r'''Write the class `PinLock`.

- `PinLock(pin)`: `pin` must be a `str` of exactly four ASCII digits (`"0000"` to `"9999"`), else `ValueError`.
- `try_pin(guess)`: `guess` must be a `str`, else `TypeError` (and nothing is counted). Then:
  - If the lock is **locked**, raise `PermissionError` (the guess is not even compared).
  - A correct guess returns `True` and sets the count of wrong tries back to `0`.
  - A wrong guess returns `False` and counts one wrong try. The **third wrong try in a row** locks the lock.
- `locked` (a `bool`) and `attempts_left` (`3` minus the wrong tries; `0` once locked) are **read-only** properties: assigning to them raises `AttributeError`.
- `reset(owner_pin, new_pin)`: if `owner_pin` is not the current PIN, raise `PermissionError` and change nothing (this is not counted as a wrong try). If it is correct, `new_pin` must be valid (else `ValueError`, nothing changes); then the new PIN is set, the lock is unlocked and the count is `0`. Works on a locked lock. Returns `None`.
- The PIN must not be stored or shown: no attribute of the object equals the PIN (`pin` itself, `_pin`, ...), `hasattr(lock, "pin")` is `False`, and `repr(lock)` is `PinLock(locked=False, attempts_left=3)` (with the current values) and never contains the PIN.

**Examples**

```python
lock = PinLock("4821")
lock.try_pin("0000"), lock.attempts_left     # (False, 2)
lock.try_pin("4821"), lock.attempts_left     # (True, 3)
```''',
    starter=r'''class PinLock:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

lock = PinLock("4821")
assert lock.locked is False and lock.attempts_left == 3
assert lock.try_pin("0000") is False and lock.attempts_left == 2 and lock.locked is False
assert lock.try_pin("4821") is True and lock.attempts_left == 3
assert lock.try_pin("1") is False and lock.try_pin("2") is False and lock.attempts_left == 1 and not lock.locked
assert lock.try_pin("4821") is True and lock.attempts_left == 3
assert lock.try_pin("a") is False and lock.try_pin("b") is False and lock.locked is False
assert lock.try_pin("c") is False
assert lock.locked is True and lock.attempts_left == 0
assert raises(PermissionError, lock.try_pin, "4821") and raises(PermissionError, lock.try_pin, "nope")
assert lock.locked is True and lock.attempts_left == 0
assert raises(TypeError, lock.try_pin, 5) and raises(PermissionError, lock.reset, 5, "1111")
assert raises(AttributeError, setattr, lock, "locked", False) and raises(AttributeError, setattr, lock, "attempts_left", 3)
assert lock.locked is True
assert raises(PermissionError, lock.reset, "9999", "1111") and lock.locked is True
assert raises(PermissionError, lock.try_pin, "4821")
assert lock.reset("4821", "7777") is None
assert lock.locked is False and lock.attempts_left == 3
assert lock.try_pin("4821") is False and lock.try_pin("7777") is True
assert lock.reset("7777", "0042") is None and lock.try_pin("0042") is True
assert raises(ValueError, lock.reset, "0042", "12") and lock.try_pin("0042") is True
assert raises(ValueError, lock.reset, "0042", "abcd") and lock.try_pin("0042") is True
lock.try_pin("x")
assert lock.attempts_left == 2
assert raises(PermissionError, lock.reset, "bad", "1111") and lock.attempts_left == 2
assert lock.reset("0042", "1111") is None and lock.attempts_left == 3 and lock.try_pin("1111") is True
for bad in (5, None, 4821):
    assert raises(TypeError, lock.try_pin, bad), bad
assert lock.attempts_left == 3
for bad in ("123", "12345", "", "12a4", "abcd", 1234, None, chr(0x661) * 4, " 123", "123 "):
    assert raises(ValueError, PinLock, bad), bad
fresh = PinLock("0731")
assert repr(fresh) == "PinLock(locked=False, attempts_left=3)"
fresh.try_pin("1")
fresh.try_pin("2")
assert repr(fresh) == "PinLock(locked=False, attempts_left=1)"
fresh.try_pin("3")
assert repr(fresh) == "PinLock(locked=True, attempts_left=0)"
assert "0731" not in repr(fresh) and "0731" not in str(fresh)
for name in ("pin", "_pin", "secret", "_secret", "code", "_code"):
    assert not hasattr(fresh, name), name
assert all(value != "0731" for value in vars(fresh).values())
assert all("0731" != str(value) for value in vars(fresh).values())
assert fresh.reset("0731", "5555") is None and all(value != "5555" for value in vars(fresh).values())
two = PinLock("1111")
other = PinLock("2222")
two.try_pin("9")
assert other.attempts_left == 3 and two.attempts_left == 2''',
    solution=r'''import hashlib


def _valid(pin):
    return isinstance(pin, str) and len(pin) == 4 and pin.isascii() and pin.isdigit()


class PinLock:
    _LIMIT = 3

    def __init__(self, pin):
        if not _valid(pin):
            raise ValueError("pin must be four digits")
        self._salt = f"lock-{id(self)}"
        self._digest = self._hash(pin)
        self._wrong = 0

    def _hash(self, pin):
        return hashlib.sha256((self._salt + pin).encode("utf-8")).hexdigest()

    @property
    def locked(self):
        return self._wrong >= self._LIMIT

    @property
    def attempts_left(self):
        return max(0, self._LIMIT - self._wrong)

    def try_pin(self, guess):
        if not isinstance(guess, str):
            raise TypeError("guess must be a string")
        if self.locked:
            raise PermissionError("the lock is locked")
        if self._hash(guess) == self._digest:
            self._wrong = 0
            return True
        self._wrong += 1
        return False

    def reset(self, owner_pin, new_pin):
        if not isinstance(owner_pin, str) or self._hash(owner_pin) != self._digest:
            raise PermissionError("wrong pin")
        if not _valid(new_pin):
            raise ValueError("pin must be four digits")
        self._digest = self._hash(new_pin)
        self._wrong = 0

    def __repr__(self):
        return f"PinLock(locked={self.locked}, attempts_left={self.attempts_left})"''',
    explanation=r'''Two things are hidden. The **secret** is stored only as a salted SHA-256 digest, so `vars(lock)` never holds the PIN and there is no getter to leak it; a guess is compared by hashing it the same way. The **count of wrong tries** is private, and the outside world sees only two read-only properties derived from it. Because `locked` is computed from `_wrong`, the two can never disagree, which is a small example of information hiding: callers cannot tell (and need not know) that the lock is a counter.

The order of checks in `try_pin` is part of the contract: the type check first (a non-string is a caller bug, not a wrong guess), then the locked check before any comparison, so a locked lock gives an attacker no yes/no answer at all. `reset` works on a locked lock, but only with the owner PIN, and a failed `reset` neither unlocks nor counts. `_valid` uses `isascii()` because `str.isdigit()` alone accepts digits from other scripts, such as Arabic-Indic digits.''',
    hints=[
        r'''Store a digest of the PIN (for example `hashlib.sha256`), never the PIN itself, and compare digests.''',
        r'''Compute `locked` and `attempts_left` from one private counter, so they cannot disagree.''',
        r'''Check the type of `guess` first, then whether the lock is locked, and only then compare.''',
    ],
),
]
