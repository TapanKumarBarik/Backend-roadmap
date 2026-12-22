# LLD 22 (Capstone: hotel reservation and dynamic rates): three problems. The DateRange value object; seasonal pricing in integer cents; the whole Hotel with Strategy and Observer.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-22-capstone.py
L = 'lld/22-capstone-project/README.md'

_DATE_RANGE = r'''from datetime import date, timedelta


class DateRange:
    """Given: an immutable half-open range [check_in, check_out) of dates."""
    __slots__ = ("check_in", "check_out")

    def __init__(self, check_in, check_out):
        if type(check_in) is not date or type(check_out) is not date or check_in >= check_out:
            raise ValueError("a stay is two dates with check_in before check_out")
        object.__setattr__(self, "check_in", check_in)
        object.__setattr__(self, "check_out", check_out)

    def __setattr__(self, name, value):
        raise AttributeError("DateRange is immutable")

    def overlaps(self, other):
        return self.check_in < other.check_out and other.check_in < self.check_out

    def nights(self):
        return [self.check_in + timedelta(days=i) for i in range((self.check_out - self.check_in).days)]

    def __eq__(self, other):
        return isinstance(other, DateRange) and (self.check_in, self.check_out) == (other.check_in, other.check_out)

    def __hash__(self):
        return hash((self.check_in, self.check_out))

    def __repr__(self):
        return "DateRange(%s, %s)" % (self.check_in, self.check_out)
'''

PROBLEMS = [
P(
    slug='stay-date-range', title='DateRange: The Half-Open Stay Value Object', topic='python-fundamentals', difficulty='intermediate', module=L,
    description='An immutable [check_in, check_out) range with overlap, back-to-back, intersection and containment, compared by value.',
    related=[
        {'slug': 'seasonal-rate-total', 'why': 'Prices a DateRange night by night.'},
        {'slug': 'hotel-capstone', 'why': 'The whole hotel built on this value object.'},
    ],
    statement=r'''A hotel stay is reserved for a **range** of nights, so the invariant lives on (room, interval). Write the value object `DateRange` using `datetime.date`.

`DateRange(check_in, check_out)`: both must be `datetime.date` objects (a `datetime` is **not** accepted) and `check_in` must be **strictly before** `check_out`; otherwise `ValueError`. The range is **half-open**: the guest sleeps the nights `check_in .. check_out - 1` and leaves on the morning of `check_out`.

Attributes and methods:

- `check_in`, `check_out`: read-only (assigning raises `AttributeError`).
- `nights()`: the list of the dates slept, in order. `len(range.nights())` is the number of nights.
- `overlaps(other)`: `True` if they share at least one night. **Back-to-back** (`a.check_out == b.check_in`) does **not** overlap.
- `touches(other)`: `True` if one ends on the day the other starts (either order).
- `intersection(other)`: the shared nights as a `DateRange`, or `None` if they do not overlap.
- `contains(day)`: `True` if `day` (a `date`) is one of the nights; `check_out` itself is not.
- equality and hash **by value**; never equal to a tuple.

**Example**

```python
a = DateRange(date(2026, 10, 1), date(2026, 10, 4))
b = DateRange(date(2026, 10, 4), date(2026, 10, 6))
a.overlaps(b), a.touches(b), len(a.nights())     # (False, True, 3)
```''',
    starter=r'''from datetime import date, timedelta


class DateRange:
    ...''',
    tests=r'''from datetime import date, datetime, timedelta

def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def d(day, month=10):
    return date(2026, month, day)

def part1():
    a, b = DateRange(d(1), d(4)), DateRange(d(4), d(6))
    assert (a.check_in, a.check_out) == (d(1), d(4))
    assert a.nights() == [d(1), d(2), d(3)] and len(b.nights()) == 2
    assert a.overlaps(b) is False and b.overlaps(a) is False
    assert a.touches(b) is True and b.touches(a) is True
    assert DateRange(d(1), d(2)).nights() == [d(1)]
    assert DateRange(date(2026, 12, 30), date(2027, 1, 2)).nights() == [date(2026, 12, 30), date(2026, 12, 31), date(2027, 1, 1)]
    assert DateRange(date(2028, 2, 28), date(2028, 3, 1)).nights() == [date(2028, 2, 28), date(2028, 2, 29)]
    return True

def part2():
    a = DateRange(d(1), d(10))
    assert a.overlaps(DateRange(d(9), d(12))) and DateRange(d(9), d(12)).overlaps(a)
    assert a.overlaps(DateRange(d(2), d(3))) and DateRange(d(2), d(3)).overlaps(a)
    assert a.overlaps(DateRange(d(1), d(10))) and a.overlaps(DateRange(d(5), d(30)))
    assert a.overlaps(DateRange(d(1, 9), d(2))) and not a.overlaps(DateRange(d(1, 9), d(1)))
    assert not a.overlaps(DateRange(d(10), d(12))) and not a.overlaps(DateRange(d(20), d(25)))
    assert not a.touches(DateRange(d(9), d(12))) and not a.touches(DateRange(d(11), d(12)))
    assert a.touches(DateRange(d(10), d(12))) and a.touches(DateRange(d(1, 9), d(1)))
    return True

def part3():
    a = DateRange(d(1), d(10))
    assert a.intersection(DateRange(d(5), d(20))) == DateRange(d(5), d(10))
    assert DateRange(d(5), d(20)).intersection(a) == DateRange(d(5), d(10))
    assert a.intersection(DateRange(d(2), d(4))) == DateRange(d(2), d(4))
    assert a.intersection(a) == a
    assert a.intersection(DateRange(d(10), d(12))) is None and a.intersection(DateRange(d(20), d(22))) is None
    assert a.contains(d(1)) and a.contains(d(9)) and not a.contains(d(10)) and not a.contains(d(30, 9))
    return True

def part4():
    a = DateRange(d(1), d(4))
    assert a == DateRange(d(1), d(4)) and a != DateRange(d(1), d(5)) and a != DateRange(d(2), d(4))
    assert a != (d(1), d(4)) and a != None
    assert hash(a) == hash(DateRange(d(1), d(4))) and len({a, DateRange(d(1), d(4)), DateRange(d(2), d(5))}) == 2
    for name in ("check_in", "check_out", "extra"):
        assert raises(AttributeError, setattr, a, name, d(9))
    assert a.check_in == d(1)
    assert raises(ValueError, DateRange, d(4), d(1)) and raises(ValueError, DateRange, d(4), d(4))
    assert raises(ValueError, DateRange, "2026-10-01", "2026-10-04") and raises(ValueError, DateRange, None, d(4))
    assert raises(ValueError, DateRange, d(1), 5) and raises(ValueError, DateRange, 1, 2)
    assert raises(ValueError, DateRange, datetime(2026, 10, 1), datetime(2026, 10, 4))
    assert raises(ValueError, DateRange, datetime(2026, 10, 1), d(4)) and raises(ValueError, DateRange, d(1), datetime(2026, 10, 4))
    return True

assert part1()
assert part2()
assert part3()
assert part4()''',
    solution=r'''from datetime import date, timedelta


class DateRange:
    __slots__ = ("check_in", "check_out")

    def __init__(self, check_in, check_out):
        if type(check_in) is not date or type(check_out) is not date or check_in >= check_out:
            raise ValueError("a stay is two dates with check_in before check_out")
        object.__setattr__(self, "check_in", check_in)
        object.__setattr__(self, "check_out", check_out)

    def __setattr__(self, name, value):
        raise AttributeError("DateRange is immutable")

    def nights(self):
        return [self.check_in + timedelta(days=i) for i in range((self.check_out - self.check_in).days)]

    def overlaps(self, other):
        return self.check_in < other.check_out and other.check_in < self.check_out

    def touches(self, other):
        return self.check_out == other.check_in or other.check_out == self.check_in

    def intersection(self, other):
        if not self.overlaps(other):
            return None
        return DateRange(max(self.check_in, other.check_in), min(self.check_out, other.check_out))

    def contains(self, day):
        return self.check_in <= day < self.check_out

    def __eq__(self, other):
        return isinstance(other, DateRange) and (self.check_in, self.check_out) == (other.check_in, other.check_out)

    def __hash__(self):
        return hash((self.check_in, self.check_out))

    def __repr__(self):
        return "DateRange(%s, %s)" % (self.check_in, self.check_out)''',
    explanation=r'''The whole design rests on one line: `a.check_in < b.check_out and b.check_in < a.check_out`. With **half-open** ranges `[check_in, check_out)`, a guest who leaves on the 4th and one who arrives on the 4th share no night, so back-to-back stays are legal and the overlap test needs only strict comparisons. `touches` is the complementary question ("do they meet end to start?") and is the building block for merging adjacent stays.

`intersection` is the shared nights: the later check-in and the earlier check-out, or `None` when `overlaps` is false (computing it without that guard would raise, because the range would be empty). Holding the dates as `datetime.date` and refusing `datetime` matters: `datetime` is a subclass of `date`, so `isinstance` would accept `2026-10-01 14:00` and the "number of nights" arithmetic would silently include time of day; the exact `type(...) is date` check keeps the value a calendar day. Immutability (`__slots__` plus a refusing `__setattr__`) and value equality make it safe as a dictionary key and shareable across threads.''',
    hints=[
        r'''`overlaps` is two strict comparisons; `touches` is `a.check_out == b.check_in` in either direction.''',
        r'''`intersection` is `DateRange(max(check_ins), min(check_outs))` when the ranges overlap, otherwise `None`; check `type(x) is date` so a `datetime` is refused.''',
    ],
),
P(
    slug='seasonal-rate-total', title='Seasonal Rate Strategy: Weekend and Peak Nights in Integer Cents', topic='python-fundamentals', difficulty='intermediate', module=L,
    description='Price a stay night by night with a weekend uplift and a December/January uplift, using integer percentages in a fixed order.',
    related=[
        {'slug': 'stay-date-range', 'why': 'The DateRange whose nights() this prices.'},
        {'slug': 'hotel-capstone', 'why': 'Plugged into the Hotel as the RateStrategy.'},
    ],
    statement=r'''The hotel prices through an injected **rate strategy**. Write `SeasonalRate(base)` with one method, `total_cents(room_type, stay)`. The `DateRange` class is **provided** in the starter code.

- `base` maps a room type (a non-empty `str`) to a nightly price in **whole cents** (an `int` of at least 1). The dict must be non-empty; the strategy keeps its own copy. Otherwise `ValueError`.
- `total_cents` adds up the price of every night of `stay` (`stay.nights()`). An unknown `room_type` raises `ValueError`.
- A night's price starts at `base[room_type]` and then, **in this order**:
  1. **Weekend night**: a **Friday or Saturday** night (`date.weekday()` is `4` or `5`; a night belongs to the day it starts) is multiplied by 125 percent: `price = price * 125 // 100`.
  2. **Peak season**: a night in **December or January** is multiplied by 140 percent: `price = price * 140 // 100`.

Use integer arithmetic with `//` only (never floats), and apply the two steps in that order, because the rounding differs if you swap them.

**Example**

```python
rate = SeasonalRate({"standard": 10000, "suite": 35000})
rate.total_cents("standard", DateRange(date(2026, 10, 8), date(2026, 10, 12)))   # 45000
```''',
    starter=_DATE_RANGE + r'''

class SeasonalRate:
    ...''',
    tests=r'''from datetime import date

def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

BASE = {"standard": 10000, "suite": 35000}

def span(a, b):
    return DateRange(date(*a), date(*b))

def part1():
    r = SeasonalRate(BASE)
    assert r.total_cents("standard", span((2026, 10, 8), (2026, 10, 9))) == 10000          # Thursday
    assert r.total_cents("standard", span((2026, 10, 9), (2026, 10, 10))) == 12500         # Friday
    assert r.total_cents("standard", span((2026, 10, 10), (2026, 10, 11))) == 12500        # Saturday
    assert r.total_cents("standard", span((2026, 10, 11), (2026, 10, 12))) == 10000        # Sunday
    assert r.total_cents("standard", span((2026, 10, 8), (2026, 10, 12))) == 45000
    assert r.total_cents("suite", span((2026, 10, 9), (2026, 10, 11))) == 87500
    return True

def part2():
    r = SeasonalRate(BASE)
    assert r.total_cents("standard", span((2026, 12, 1), (2026, 12, 2))) == 14000          # Tuesday, peak
    assert r.total_cents("standard", span((2027, 1, 1), (2027, 1, 2))) == 17500            # Friday, peak
    assert r.total_cents("suite", span((2027, 1, 1), (2027, 1, 2))) == 61250
    assert r.total_cents("standard", span((2026, 12, 31), (2027, 1, 2))) == 14000 + 17500
    assert r.total_cents("standard", span((2027, 1, 31), (2027, 2, 2))) == 14000 + 10000   # Sunday Jan, Monday Feb
    assert r.total_cents("standard", span((2026, 11, 30), (2026, 12, 1))) == 10000
    return True

def part3():
    assert SeasonalRate({"t": 3}).total_cents("t", span((2027, 1, 1), (2027, 1, 2))) == 4       # weekend first, then peak
    assert SeasonalRate({"t": 999}).total_cents("t", span((2026, 10, 9), (2026, 10, 10))) == 1248
    assert SeasonalRate({"t": 999}).total_cents("t", span((2026, 12, 1), (2026, 12, 2))) == 1398
    assert SeasonalRate({"t": 1}).total_cents("t", span((2026, 10, 9), (2026, 10, 10))) == 1
    return True

def part4():
    base = {"standard": 10000}
    r = SeasonalRate(base)
    base["standard"] = 1
    assert r.total_cents("standard", span((2026, 10, 8), (2026, 10, 9))) == 10000
    assert raises(ValueError, r.total_cents, "villa", span((2026, 10, 8), (2026, 10, 9)))
    assert raises(ValueError, SeasonalRate, {}) and raises(ValueError, SeasonalRate, None) and raises(ValueError, SeasonalRate, [("a", 1)])
    assert raises(ValueError, SeasonalRate, {"": 100}) and raises(ValueError, SeasonalRate, {1: 100})
    assert raises(ValueError, SeasonalRate, {"a": 0}) and raises(ValueError, SeasonalRate, {"a": -5})
    assert raises(ValueError, SeasonalRate, {"a": 1.5}) and raises(ValueError, SeasonalRate, {"a": True}) and raises(ValueError, SeasonalRate, {"a": "100"})
    return True

assert part1()
assert part2()
assert part3()
assert part4()''',
    solution=_DATE_RANGE + r'''

class SeasonalRate:
    def __init__(self, base):
        if type(base) is not dict or not base:
            raise ValueError("base must be a non-empty dict")
        for name, cents in base.items():
            if type(name) is not str or name == "" or type(cents) is not int or cents < 1:
                raise ValueError("bad room type or price")
        self._base = dict(base)

    def total_cents(self, room_type, stay):
        if room_type not in self._base:
            raise ValueError("unknown room type")
        total = 0
        for night in stay.nights():
            price = self._base[room_type]
            if night.weekday() in (4, 5):
                price = price * 125 // 100
            if night.month in (12, 1):
                price = price * 140 // 100
            total += price
        return total''',
    explanation=r'''A pricing rule is a **pure function** of room type and dates, which is exactly what makes it a Strategy: the hotel calls `rates.total_cents(...)` and never learns about weekends or seasons. Each night is priced on its own (the night belongs to the day it starts), then summed, so a stay that crosses a boundary (Thursday to Monday, or December into January) is priced correctly night by night.

Money stays in **integer cents** with `// 100`, so there is no float drift and the result is reproducible. The **order of the two uplifts is part of the contract**: with a base of 3 cents, weekend-then-peak gives `3 -> 3 -> 4`, while peak-then-weekend would give `3 -> 4 -> 5`, because each `//` rounds down. The strategy also copies the price table on the way in, so mutating the dictionary afterwards cannot change an existing strategy.''',
    hints=[
        r'''Loop over `stay.nights()`; for each night start from the base price, apply the weekend step if `weekday() in (4, 5)`, then the peak step if `month in (12, 1)`.''',
        r'''Use `price * 125 // 100` and `price * 140 // 100` in that order, and copy the `base` dict in the constructor.''',
    ],
),
P(
    slug='hotel-capstone', title='Capstone: Hotel with Strategy, Observer and Idempotent Cancel', topic='python-fundamentals', difficulty='advanced', module=L,
    description='Search, book (re-checking), price through an injected strategy, notify observers after the change, and cancel idempotently.',
    related=[
        {'slug': 'stay-date-range', 'why': 'The value object the rooms are keyed on.'},
        {'slug': 'seasonal-rate-total', 'why': 'A ready-made rate strategy to plug in.'},
        {'slug': 'all-or-nothing-seat-claim', 'why': 'The same all-or-nothing booking idea for seats.'},
    ],
    statement=r'''Assemble the capstone. `DateRange` and `RoomUnavailable` are **provided** in the starter code. Write `Hotel(rooms, rates, observers=None)`.

- `rooms` maps a room id (non-empty `str`) to its room type (non-empty `str`); it must be a non-empty `dict`. The hotel keeps its own copy.
- `rates` is a **callable** `rates(room_type, stay) -> int` (cents). `observers` is an optional `list` of objects with `on_confirmed(reservation)` and `on_cancelled(reservation)`; the hotel keeps its own copy of the list.
- A `Reservation` has `id`, `room_id`, `guest`, `stay`, `total_cents` and `status` (`"CONFIRMED"` or `"CANCELLED"`).

Methods:

- `search(room_type, stay)`: the **sorted** list of room ids of that type with no `CONFIRMED` reservation overlapping `stay`. Unknown type: `ValueError`. It is advisory only.
- `book(guest, room_type, stay)`: validate first (`guest` a non-empty `str`, `room_type` known, `stay` a `DateRange`, else `ValueError`, and a failed validation uses **no id**). Then take the next id `"RES-1"`, `"RES-2"`, ... (an attempt that finds **no free room still uses its id**), **re-check** the rooms in sorted id order and take the **first free one**. If none is free raise `RoomUnavailable`. Otherwise store a `CONFIRMED` reservation priced with `rates(room_type, stay)`, **then** notify every observer's `on_confirmed(reservation)` in list order, and return the reservation.
- `cancel(reservation_id)`: unknown id (or a non-string): `ValueError`. If the reservation is already `CANCELLED` return `False` and notify nobody. Otherwise set it `CANCELLED`, notify `on_cancelled(reservation)`, and return `True`. The room is free again.
- `reservation(reservation_id)`: the stored reservation, or `ValueError`.
- `observer_failures`: a property, the number of observer calls that raised. **An observer that raises must never undo or block the booking or cancel**: swallow the exception, count it, and keep notifying the others.''',
    starter=_DATE_RANGE + r'''

class RoomUnavailable(Exception):
    pass


class Hotel:
    ...''',
    tests=r'''from datetime import date

def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def span(a, b):
    return DateRange(date(2026, 10, a), date(2026, 10, b))

ROOMS = {"101": "standard", "102": "standard", "201": "suite"}

def rates(room_type, stay):
    return (10000 if room_type == "standard" else 30000) * len(stay.nights())

class Rec:
    def __init__(self, tag, log):
        self.tag, self.log = tag, log
    def on_confirmed(self, res):
        self.log.append((self.tag, "confirmed", res.id, res.status))
    def on_cancelled(self, res):
        self.log.append((self.tag, "cancelled", res.id, res.status))

class Boom:
    def on_confirmed(self, res):
        raise RuntimeError("sms down")
    def on_cancelled(self, res):
        raise RuntimeError("sms down")

def part1():
    h = Hotel(ROOMS, rates)
    assert h.search("standard", span(1, 3)) == ["101", "102"] and h.search("suite", span(1, 3)) == ["201"]
    a = h.book("Ada", "standard", span(1, 3))
    assert (a.id, a.room_id, a.guest, a.stay, a.total_cents, a.status) == ("RES-1", "101", "Ada", span(1, 3), 20000, "CONFIRMED")
    assert h.search("standard", span(1, 3)) == ["102"] and h.search("standard", span(2, 4)) == ["102"]
    b = h.book("Bob", "standard", span(2, 5))
    assert (b.id, b.room_id, b.total_cents) == ("RES-2", "102", 30000)
    assert raises(RoomUnavailable, h.book, "Cy", "standard", span(2, 3))
    d = h.book("Dee", "standard", span(3, 5))
    assert d.id == "RES-4" and d.room_id == "101"
    assert h.book("Eve", "suite", span(1, 2)).room_id == "201"
    assert h.search("standard", span(5, 6)) == ["101", "102"]
    assert h.reservation("RES-1") is a
    return True

def part2():
    h = Hotel(ROOMS, rates)
    a = h.book("Ada", "standard", span(1, 3))
    h.book("Bob", "standard", span(1, 3))
    assert raises(RoomUnavailable, h.book, "Cy", "standard", span(1, 3))
    assert h.cancel("RES-1") is True and a.status == "CANCELLED"
    assert h.cancel("RES-1") is False and h.cancel("RES-1") is False
    assert h.search("standard", span(1, 3)) == ["101"]
    c = h.book("Cy", "standard", span(1, 3))
    assert c.id == "RES-4" and c.room_id == "101"
    assert raises(ValueError, h.cancel, "RES-99") and raises(ValueError, h.cancel, 1) and raises(ValueError, h.cancel, None) and raises(ValueError, h.cancel, [])
    assert raises(ValueError, h.reservation, "nope")
    return True

def part3():
    log = []
    h = Hotel(ROOMS, rates, [Rec("first", log), Boom(), Rec("last", log)])
    a = h.book("Ada", "standard", span(1, 3))
    assert log == [("first", "confirmed", "RES-1", "CONFIRMED"), ("last", "confirmed", "RES-1", "CONFIRMED")]
    assert h.observer_failures == 1 and h.reservation("RES-1") is a
    del log[:]
    assert h.cancel("RES-1") is True
    assert log == [("first", "cancelled", "RES-1", "CANCELLED"), ("last", "cancelled", "RES-1", "CANCELLED")]
    assert h.observer_failures == 2
    del log[:]
    assert h.cancel("RES-1") is False and log == [] and h.observer_failures == 2
    h.book("Bob", "standard", span(1, 3))
    h.book("Cy", "standard", span(1, 3))
    del log[:]
    assert raises(RoomUnavailable, h.book, "Di", "standard", span(1, 3)) and log == []
    seen = []
    class Lookup:
        def on_confirmed(self, res):
            seen.append(h2.reservation(res.id).status)
    h2 = Hotel(ROOMS, rates, [Lookup()])
    h2.book("Ann", "suite", span(1, 2))
    assert seen == ["CONFIRMED"] and h2.observer_failures == 0
    return True

def part4():
    h = Hotel(ROOMS, rates)
    for bad in (("", "standard", span(1, 2)), (None, "standard", span(1, 2)), ("A", "villa", span(1, 2)), ("A", None, span(1, 2)),
                ("A", "standard", (1, 2)), ("A", "standard", None)):
        assert raises(ValueError, h.book, *bad), bad
    assert raises(ValueError, h.search, "villa", span(1, 2)) and raises(ValueError, h.search, None, span(1, 2))
    assert h.book("Ada", "standard", span(1, 2)).id == "RES-1"
    rooms = {"a": "t"}
    obs = []
    h2 = Hotel(rooms, rates, obs)
    rooms["b"] = "t"
    obs.append(Boom())
    assert h2.search("t", span(1, 2)) == ["a"] and h2.book("X", "t", span(1, 2)).room_id == "a" and h2.observer_failures == 0
    for bad in ({}, None, [("a", "t")], {"": "t"}, {"a": ""}, {1: "t"}, {"a": 5}):
        assert raises(ValueError, Hotel, bad, rates), bad
    assert raises(ValueError, Hotel, ROOMS, None) and raises(ValueError, Hotel, ROOMS, "rates")
    assert raises(ValueError, Hotel, ROOMS, rates, "obs") and raises(ValueError, Hotel, ROOMS, rates, (Boom(),))
    return True

assert part1()
assert part2()
assert part3()
assert part4()''',
    solution=_DATE_RANGE + r'''

class RoomUnavailable(Exception):
    pass


class Reservation:
    def __init__(self, id, room_id, guest, stay, total_cents):
        self.id, self.room_id, self.guest, self.stay = id, room_id, guest, stay
        self.total_cents, self.status = total_cents, "CONFIRMED"


class Hotel:
    def __init__(self, rooms, rates, observers=None):
        if type(rooms) is not dict or not rooms:
            raise ValueError("rooms must be a non-empty dict")
        for room_id, room_type in rooms.items():
            if type(room_id) is not str or room_id == "" or type(room_type) is not str or room_type == "":
                raise ValueError("bad room")
        if not callable(rates):
            raise ValueError("rates must be callable")
        if observers is not None and type(observers) is not list:
            raise ValueError("observers must be a list")
        self._rooms = dict(rooms)
        self._rates = rates
        self._observers = list(observers or [])
        self._reservations = {}
        self._counter = 0
        self._failures = 0

    @property
    def observer_failures(self):
        return self._failures

    def _free(self, room_id, stay):
        return all(r.status != "CONFIRMED" or r.room_id != room_id or not r.stay.overlaps(stay)
                   for r in self._reservations.values())

    def _of_type(self, room_type):
        if type(room_type) is not str or room_type not in self._rooms.values():
            raise ValueError("unknown room type")
        return sorted(r for r, t in self._rooms.items() if t == room_type)

    def search(self, room_type, stay):
        return [r for r in self._of_type(room_type) if self._free(r, stay)]

    def _notify(self, method, reservation):
        for observer in self._observers:
            try:
                getattr(observer, method)(reservation)
            except Exception:
                self._failures += 1

    def book(self, guest, room_type, stay):
        if type(guest) is not str or guest == "" or not isinstance(stay, DateRange):
            raise ValueError("bad booking")
        candidates = self._of_type(room_type)
        self._counter += 1
        reservation_id = "RES-%d" % self._counter
        for room_id in candidates:
            if self._free(room_id, stay):
                reservation = Reservation(reservation_id, room_id, guest, stay, self._rates(room_type, stay))
                self._reservations[reservation_id] = reservation
                self._notify("on_confirmed", reservation)
                return reservation
        raise RoomUnavailable(room_type)

    def reservation(self, reservation_id):
        if type(reservation_id) is not str or reservation_id not in self._reservations:
            raise ValueError("unknown reservation")
        return self._reservations[reservation_id]

    def cancel(self, reservation_id):
        reservation = self.reservation(reservation_id)
        if reservation.status == "CANCELLED":
            return False
        reservation.status = "CANCELLED"
        self._notify("on_cancelled", reservation)
        return True''',
    explanation=r'''This is the capstone's whole design in one class. The **invariant** (no two `CONFIRMED` reservations of one room overlap) is enforced where the data lives: `book` does not trust an earlier `search`, it **re-checks** each candidate room and takes the first free one, so a stale answer simply becomes `RoomUnavailable`. In a threaded service the re-check and the insert are one critical section under that room's lock, and the notification happens **after** the lock is released; here, with no threads, the order of operations (check, store, then notify) is what the tests pin.

Pricing is injected (`rates` is any callable, so `SeasonalRate(...).total_cents` plugs straight in) and observers are called only after the state has changed, with their failures **counted and swallowed**, so a dead SMS provider can neither undo a confirmed booking nor stop the other observers. `cancel` is **idempotent**: a retry returns `False` and fires no second notification. Two details are easy to miss and are tested: validation errors use no id, while an attempt that finds no free room does burn one (the ids are an audit trail of attempts); and the hotel copies the `rooms` dict and the observer list, so later mutation by the caller cannot change its behaviour.''',
    hints=[
        r'''Keep `{id: Reservation}`; a room is free for `stay` when no `CONFIRMED` reservation of that room overlaps. Search and book both use this one helper.''',
        r'''In `book`: validate, then bump the counter, then try rooms in sorted order; store, then notify. In `_notify` wrap each call in `try/except Exception` and count failures.''',
    ],
),
]
