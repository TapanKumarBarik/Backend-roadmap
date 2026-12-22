# LLD 25.8 (Adapter): a sensor with text readings in any unit, a legacy status-code store behind a dict-like face, and a push source behind a pull interface.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-08-adapter.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/08-adapter/README.md'

PROBLEMS = [
P(
    slug='adapter-temperature-sensor', title='Adapter: Text Readings in Any Unit to Celsius', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Adapt a vendor sensor that returns strings like "72.5F" to a port that returns a float in Celsius, and refuse readings that cannot be real.',
    related=[
        {'slug': 'payment-adapter', 'why': 'The same job for money instead of temperature.'},
        {'slug': 'lld-payment-adapters', 'why': 'Several vendors behind one port.'},
    ],
    statement=r'''A vendor class has a method `read_raw()` that returns a string such as `"72.5F"`, `" -40 c "` or `"273.15K"`. Our code wants a port with `read()` that returns a **float in Celsius rounded to 2 decimals**.

Write `CelsiusSensor(sensor)`:

- The constructor raises `TypeError` if `sensor` has no callable `read_raw`.
- `read()` calls `sensor.read_raw()` exactly once and parses the string: strip spaces, the **last character** is the unit (`C`, `F` or `K`, upper or lower case), the rest (spaces allowed between) is a number. Convert: `F` gives `(f - 32) * 5 / 9`, `K` gives `k - 273.15`, `C` is unchanged.
- Raise `ValueError` for: a reading that is not a string, an unknown or missing unit, a number that does not parse, `nan` or `inf`, and a temperature below absolute zero: the converted value, **rounded to 2 decimals**, is below `-273.15` C (so `-459.67F` and `0K` are fine).
- `average(n)` takes `n` readings (`n` an `int` of at least 1, not `bool`, else `ValueError`), and returns the mean of the rounded readings, rounded to 2 decimals. It calls `read_raw` exactly `n` times.

**Example**

```python
CelsiusSensor(vendor).read()   # vendor says "72.5F"  ->  22.5
```''',
    starter=r'''class CelsiusSensor:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Vendor:
    def __init__(self, *readings):
        self.readings = list(readings)
        self.calls = 0
    def read_raw(self):
        self.calls += 1
        return self.readings[(self.calls - 1) % len(self.readings)]

def one(text):
    return CelsiusSensor(Vendor(text)).read()

for text, expected in (("72.5F", 22.5), ("98.6F", 37.0), ("212F", 100.0), ("32F", 0.0), ("-40F", -40.0), ("50f", 10.0), (" 100.4 F ", 38.0), ("-459.67F", -273.15),
                       ("21.5C", 21.5), ("-40c", -40.0), ("0C", 0.0), (" 7 C", 7.0), ("-273.15C", -273.15),
                       ("300K", 26.85), ("273.15K", 0.0), ("373.15k", 100.0), ("0K", -273.15), ("310.15K", 37.0)):
    r = one(text)
    assert type(r) is float and r == expected, (text, r)
assert one("20.126C") == 20.13 and one("20.124C") == 20.12 and one("-273.151C") == -273.15
v = Vendor("72.5F")
s = CelsiusSensor(v)
assert v.calls == 0
s.read()
assert v.calls == 1
v2 = Vendor("72.5F", "74.3F", "76.1F")
s2 = CelsiusSensor(v2)
assert s2.average(3) == 23.5 and v2.calls == 3
assert s2.average(1) == 22.5 and v2.calls == 4
v3 = Vendor("21.1C", "22.2C")
assert CelsiusSensor(v3).average(2) == 21.65 and v3.calls == 2
v4 = Vendor("1C", "2C", "4C")
assert CelsiusSensor(v4).average(3) == 2.33
for bad in ("", "  ", "F", "C", "72.5", "72.5X", "72,5C", "abcC", "--5C", "nanC", "infC", "-infF", "1e999K", "-300C", "-460F", "-1K", "5 5C", "5R", "5 x", "-273.156C"):
    assert raises(ValueError, one, bad), bad
for bad in (72.5, None, 5, b"72C", ["72C"]):
    assert raises(ValueError, one, bad), bad
for bad in (0, -1, True, 2.0, "2", None):
    assert raises(ValueError, s2.average, bad), bad
assert raises(TypeError, CelsiusSensor, object()) and raises(TypeError, CelsiusSensor, None)
class NoCall:
    read_raw = "text"
assert raises(TypeError, CelsiusSensor, NoCall())''',
    solution=r'''import math


class CelsiusSensor:
    def __init__(self, sensor):
        if not callable(getattr(sensor, "read_raw", None)):
            raise TypeError("the sensor needs a read_raw method")
        self._sensor = sensor

    def read(self):
        raw = self._sensor.read_raw()
        if type(raw) is not str:
            raise ValueError("a reading is a string")
        raw = raw.strip()
        if len(raw) < 2:
            raise ValueError("a reading is a number and a unit")
        unit = raw[-1].upper()
        if unit not in ("C", "F", "K"):
            raise ValueError("unknown unit: " + raw[-1])
        try:
            number = float(raw[:-1])
        except ValueError:
            raise ValueError("not a number: " + raw[:-1].strip()) from None
        if not math.isfinite(number):
            raise ValueError("the number must be finite")
        if unit == "F":
            number = (number - 32) * 5 / 9
        elif unit == "K":
            number = number - 273.15
        number = round(number, 2)
        if number < -273.15:
            raise ValueError("below absolute zero")
        return number

    def average(self, n):
        if type(n) is not int or n < 1:
            raise ValueError("n must be an int of at least 1")
        readings = [self.read() for _ in range(n)]
        return round(sum(readings) / n, 2)''',
    explanation=r'''The adapter is the only place that knows the vendor's text format, its three units and its quirks. Our code sees one method, `read()`, and one unit. Two details are worth copying: the reading is parsed **once per `read()`** (the adapter does not call the vendor twice to be careful), and the checks that make a reading impossible (not finite, below absolute zero) are done at the boundary, so nothing wrong travels into the rest of the program.

The rounding comes before the absolute-zero check on purpose: `-459.67F` converts to `-273.15000000000003`, which is the same temperature as `-273.15C` seen through floating point, and rejecting it would be wrong.''',
    hints=[
        r'''Take `raw.strip()`, then the last character as the unit and everything before it as the number for `float()`.''',
        r'''`float("nan")` and `float("inf")` parse fine, so check `math.isfinite` yourself.''',
        r'''Round to 2 decimals first, then compare with `-273.15`.''',
    ],
),
P(
    slug='adapter-status-code-store', title='Adapter: Status Codes in, Exceptions and a Dict Face Out', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Wrap a legacy store whose fetch returns (code, value) so callers get a mapping with KeyError, PermissionError and a safe get.',
    related=[
        {'slug': 'payment-adapter', 'why': 'Translating one interface into another.'},
        {'slug': 'python-solid-dip-notification-port', 'why': 'Depending on a port you own.'},
    ],
    statement=r'''A legacy store has one method, `fetch(key)`, that returns a pair `(code, value)`:

- code `0`: found, `value` is the data;
- code `1`: no such key;
- code `2`: access denied;
- any other code: an internal error.

Write `StoreAdapter(legacy)` that gives callers a mapping-like face:

- `store[key]` returns the value for code 0; code 1 raises `KeyError(key)`; code 2 raises `PermissionError(key)`; any other code raises `RuntimeError("legacy error <code>")` (for example `legacy error 7`).
- `store.get(key, default=None)` returns the value, or `default` when the key is **missing** (code 1). A denied or failing fetch still raises its exception.
- `key in store` is `True` for code 0, `False` for code 1, and for the other codes raises the same exception as `store[key]`.
- Every method makes **exactly one** `fetch` call. A `key` that is not a non-empty `str` raises `TypeError` **before** any fetch. The constructor raises `TypeError` if `legacy` has no callable `fetch`.

**Example**

```python
store = StoreAdapter(legacy)
store.get("nope", 0)    # 0, when the legacy code is 1
```''',
    starter=r'''class StoreAdapter:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Legacy:
    def __init__(self):
        self.calls = []
        self.table = {"a": (0, 10), "none": (0, None), "gone": (1, None), "locked": (2, None), "broken": (7, None), "odd": (-1, None), "big": (500, None)}
    def fetch(self, key):
        self.calls.append(key)
        return self.table.get(key, (1, None))

legacy = Legacy()
store = StoreAdapter(legacy)
assert legacy.calls == []
assert store["a"] == 10 and legacy.calls == ["a"]
assert store["none"] is None
assert raises(KeyError, store.__getitem__, "gone") and raises(KeyError, store.__getitem__, "missing")
try:
    store["gone"]
except KeyError as error:
    assert error.args == ("gone",)
assert raises(PermissionError, store.__getitem__, "locked")
try:
    store["locked"]
except PermissionError as error:
    assert error.args == ("locked",)
for key, text in (("broken", "legacy error 7"), ("odd", "legacy error -1"), ("big", "legacy error 500")):
    try:
        store[key]
        raise AssertionError("no error")
    except RuntimeError as error:
        assert str(error) == text, str(error)
legacy.calls.clear()
assert store.get("a") == 10 and store.get("a", 99) == 10 and legacy.calls == ["a", "a"]
assert store.get("none", 5) is None
assert store.get("gone") is None and store.get("gone", 0) == 0 and store.get("missing", "d") == "d"
assert raises(PermissionError, store.get, "locked") and raises(PermissionError, store.get, "locked", 1)
assert raises(RuntimeError, store.get, "broken") and raises(RuntimeError, store.get, "broken", 1)
legacy.calls.clear()
assert ("a" in store) is True and ("none" in store) is True and ("gone" in store) is False and ("missing" in store) is False
assert legacy.calls == ["a", "none", "gone", "missing"]
assert raises(PermissionError, store.__contains__, "locked") and raises(RuntimeError, store.__contains__, "broken")
legacy.calls.clear()
for bad in ("", 5, None, ["a"], b"a", 1.5):
    assert raises(TypeError, store.__getitem__, bad) and raises(TypeError, store.get, bad) and raises(TypeError, store.__contains__, bad), bad
assert legacy.calls == []
assert raises(TypeError, StoreAdapter, object()) and raises(TypeError, StoreAdapter, None)
class NoFetch:
    fetch = 5
assert raises(TypeError, StoreAdapter, NoFetch())''',
    solution=r'''class StoreAdapter:
    def __init__(self, legacy):
        if not callable(getattr(legacy, "fetch", None)):
            raise TypeError("the legacy store needs a fetch method")
        self._legacy = legacy

    def _lookup(self, key):
        if type(key) is not str or not key:
            raise TypeError("key must be a non-empty string")
        code, value = self._legacy.fetch(key)
        if code == 0:
            return True, value
        if code == 1:
            return False, None
        if code == 2:
            raise PermissionError(key)
        raise RuntimeError("legacy error " + str(code))

    def __getitem__(self, key):
        found, value = self._lookup(key)
        if not found:
            raise KeyError(key)
        return value

    def get(self, key, default=None):
        found, value = self._lookup(key)
        return value if found else default

    def __contains__(self, key):
        return self._lookup(key)[0]''',
    explanation=r'''The legacy API reports trouble with numbers; Python callers expect exceptions and `get`. The adapter has **one** translation point, `_lookup`, which turns the code into either a result or the right exception, and the three public methods are thin views of it. That is why each makes exactly one `fetch`, and why a denied key behaves the same in `[]`, `get` and `in`.

Note the two different meanings of "no value": `store.get("none", 5)` is `None` because the key exists and holds `None`, while a missing key gives the default. Using the value `None` as the "missing" marker would get this wrong; the adapter carries a separate `found` flag.''',
    hints=[
        r'''Write one private method that returns `(found, value)` or raises; build `[]`, `get` and `in` on it.''',
        r'''Check the key type before calling `fetch`.''',
        r'''A stored `None` is a real value: do not use `None` to mean "missing".''',
    ],
),
P(
    slug='adapter-push-to-pull', title='Adapter: A Push Source Behind a Pull Interface', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Adapt a source that calls you back with each item into take(n) and first(), and make the source stop as soon as you have enough.',
    related=[
        {'slug': 'lld-tree-iterator', 'why': 'Another walk that hands items out one at a time.'},
        {'slug': 'payment-adapter', 'why': 'Translating one interface into another.'},
    ],
    statement=r'''A legacy source has one method, `run(callback)`: it calls `callback(item)` for every item, in order, and **stops as soon as `callback` returns `False`**. Any other return value (including `None`) means "keep going". It can be run again from the start.

Write `PullAdapter(source)` that offers a pull interface:

- `take(n)` returns a **list of the first `n` items** (fewer if the source has fewer). `n` must be an `int` of at least 0, not `bool` (`ValueError`). It starts the source with **one** `run` call, and the source must be stopped right after the `n`-th item: no further item is delivered. `take(0)` returns `[]` and does **not** run the source.
- `first(default=None)` returns the first item, or `default` if the source has no items (it stops the source after one item).
- Each call starts the source again from the beginning.
- The constructor raises `TypeError` if `source` has no callable `run`.

**Example**

```python
PullAdapter(source).take(2)    # [first item, second item], and the source delivered only two
```''',
    starter=r'''class PullAdapter:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Source:
    def __init__(self, items):
        self.items = list(items)
        self.runs = 0
        self.delivered = 0
    def run(self, callback):
        self.runs += 1
        for item in self.items:
            self.delivered += 1
            if callback(item) is False:
                return

src = Source(["a", "b", "c", "d"])
pull = PullAdapter(src)
assert src.runs == 0
assert pull.take(2) == ["a", "b"] and src.runs == 1 and src.delivered == 2
assert pull.take(1) == ["a"] and src.runs == 2 and src.delivered == 3
assert pull.take(4) == ["a", "b", "c", "d"] and src.delivered == 7
assert pull.take(10) == ["a", "b", "c", "d"] and src.delivered == 11 and src.runs == 4
runs = src.runs
assert pull.take(0) == [] and src.runs == runs and src.delivered == 11
assert pull.first() == "a" and src.runs == runs + 1 and src.delivered == 12
empty = Source([])
pe = PullAdapter(empty)
assert pe.take(3) == [] and empty.runs == 1 and empty.delivered == 0
assert pe.first() is None and pe.first("none") == "none" and pe.first(default=0) == 0
assert PullAdapter(Source([None, 1])).first("d") is None
assert PullAdapter(Source([None, 1])).take(2) == [None, 1]
assert PullAdapter(Source([False, True])).take(2) == [False, True]
one = Source([7])
assert PullAdapter(one).take(1) == [7] and one.delivered == 1
res = PullAdapter(src).take(3)
res.append("x")
assert PullAdapter(src).take(3) == ["a", "b", "c"]
class Counting:
    def __init__(self):
        self.stopped_after = None
        self.seen = 0
    def run(self, callback):
        for i in range(1000):
            self.seen += 1
            if callback(i) is False:
                self.stopped_after = i
                return
endless = Counting()
assert PullAdapter(endless).take(5) == [0, 1, 2, 3, 4] and endless.stopped_after == 4 and endless.seen == 5
assert PullAdapter(endless).first() == 0 and endless.stopped_after == 0
for bad in (-1, True, 1.5, "2", None):
    assert raises(ValueError, pull.take, bad), bad
assert raises(TypeError, PullAdapter, object()) and raises(TypeError, PullAdapter, None)
class NoRun:
    run = 3
assert raises(TypeError, PullAdapter, NoRun())
assert src.runs == 7''',
    solution=r'''class PullAdapter:
    def __init__(self, source):
        if not callable(getattr(source, "run", None)):
            raise TypeError("the source needs a run method")
        self._source = source

    def take(self, n):
        if type(n) is not int or n < 0:
            raise ValueError("n must be an int of at least 0")
        items = []
        if n == 0:
            return items

        def collect(item):
            items.append(item)
            return len(items) < n

        self._source.run(collect)
        return items

    def first(self, default=None):
        items = self.take(1)
        return items[0] if items else default''',
    explanation=r'''A push source owns the loop; a pull consumer wants to own it. The adapter bridges the two with a callback that **collects** and **says when to stop**: returning `len(items) < n` is `True` (keep going) until the n-th item arrives and then `False`, which the source treats as "stop now". That is the difference between `take(2)` delivering two items and delivering the whole feed and throwing most of it away.

`first` is built on `take(1)`, so there is one place that knows how to start and stop the source. `take(0)` returns before calling `run`, because a source that is started with nothing to collect would deliver its first item for no reason.''',
    hints=[
        r'''The callback appends the item and returns `False` once you have `n` items.''',
        r'''`take(0)` must return `[]` without calling `run`.''',
        r'''Build `first` on `take(1)`, and use the length of the list, not the value of the item, to see if there was one.''',
    ],
),
]
