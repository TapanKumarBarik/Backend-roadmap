# LLD 41.1 (Unit testing, fakes and mocks): a fake clock behind a TTL cache, a small spy test double, and a retry with an injected sleep.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-41-01-unit-testing-fakes-mocks.py
LECTURE = 'lld/41-unit-testing-and-domain-events-in-lld/01-unit-testing-fakes-mocks/README.md'

PROBLEMS = [
P(
    slug='test41-fake-clock-ttl', title='Testability: A Fake Clock and a TTL Cache That Uses It', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a FakeClock that tests can move by hand and a cache that asks an injected clock for the time, so expiry is tested without sleeping.',
    related=[
        {'slug': 'static-injected-clock', 'why': 'The same idea of passing the clock in.'},
        {'slug': 'lld-lru-cache', 'why': 'Another cache with strict rules.'},
    ],
    statement=r'''Write `FakeClock` and `TtlCache`.

`FakeClock(start=0)`:

- `now()` returns the current fake time. `start` is an `int` or `float` (not `bool`; `TypeError`).
- `advance(seconds)` moves time forward by `seconds` (an `int` or `float`, not `bool`: `TypeError`; a negative number raises `ValueError`; `0` is allowed).

`TtlCache(clock, ttl)`:

- `clock` is any object with a callable `now` method (`TypeError` otherwise); `ttl` is a number greater than `0` (`TypeError` for a wrong type, `ValueError` for `0` or less).
- `put(key, value)` stores a value and starts its timer **now**. Putting a key again replaces the value and restarts the timer.
- `get(key)` returns the value, or `None` if the key is missing or has expired. An entry has expired when `clock.now() - stored_at >= ttl` (so it is already gone **exactly** at `ttl`).
- `size()` counts only entries that have **not** expired, and expired entries are removed when they are noticed (by `get` or `size`).
- `key` is any hashable value.

**Example**

```python
clock = FakeClock()
cache = TtlCache(clock, ttl=10)
cache.put("a", 1)
clock.advance(9)
cache.get("a")     # 1
clock.advance(1)
cache.get("a")     # None  (age 10 is expired)
```''',
    starter=r'''class FakeClock:
    ...


class TtlCache:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

clock = FakeClock()
assert clock.now() == 0 and FakeClock(100).now() == 100 and FakeClock(2.5).now() == 2.5
clock.advance(3)
clock.advance(0)
clock.advance(1.5)
assert clock.now() == 4.5
for bad in (-1, -0.1):
    assert raises(ValueError, clock.advance, bad), bad
for bad in ("1", None, True, [1]):
    assert raises(TypeError, clock.advance, bad), bad
for bad in ("0", None, True):
    assert raises(TypeError, FakeClock, bad), bad
assert clock.now() == 4.5
clock = FakeClock()
cache = TtlCache(clock, ttl=10)
assert cache.get("a") is None and cache.size() == 0
cache.put("a", 1)
assert cache.get("a") == 1 and cache.size() == 1
clock.advance(9)
assert cache.get("a") == 1 and cache.size() == 1
clock.advance(1)
assert cache.get("a") is None and cache.size() == 0
cache.put("b", 2)
clock.advance(5)
cache.put("c", 3)
clock.advance(5)
assert cache.get("b") is None and cache.get("c") == 3 and cache.size() == 1
clock.advance(4)
assert cache.get("c") == 3
clock.advance(1)
assert cache.get("c") is None
cache.put("d", 4)
clock.advance(8)
cache.put("d", 5)
clock.advance(8)
assert cache.get("d") == 5
clock.advance(2)
assert cache.get("d") is None
cache.put("e", 1)
cache.put("f", 2)
clock.advance(6)
cache.put("g", 3)
assert cache.size() == 3
clock.advance(4)
assert cache.size() == 1 and cache.get("g") == 3
clock.advance(6)
assert cache.size() == 0
cache.put("h", None)
assert cache.size() == 1
cache.put(("t", 1), "tuple key")
assert cache.get(("t", 1)) == "tuple key" and cache.get(("t", 2)) is None
zero = TtlCache(FakeClock(), ttl=1)
zero.put("k", "v")
assert zero.get("k") == "v"
frac = FakeClock()
fast = TtlCache(frac, ttl=0.5)
fast.put("k", 1)
frac.advance(0.25)
assert fast.get("k") == 1
frac.advance(0.25)
assert fast.get("k") is None
big = FakeClock(1000)
late = TtlCache(big, 5)
late.put("k", 1)
big.advance(4)
assert late.get("k") == 1
big.advance(1)
assert late.get("k") is None
a, b = FakeClock(), FakeClock()
ca, cb = TtlCache(a, 5), TtlCache(b, 5)
ca.put("k", 1)
cb.put("k", 1)
a.advance(5)
assert ca.get("k") is None and cb.get("k") == 1
class Wall:
    def __init__(self):
        self.t = 0
    def now(self):
        return self.t
wall = Wall()
w = TtlCache(wall, 3)
w.put("k", "v")
wall.t = 2
assert w.get("k") == "v"
wall.t = 3
assert w.get("k") is None
for bad in (None, 5, "clock", object()):
    assert raises(TypeError, TtlCache, bad, 5), bad
class NoCall:
    now = 5
assert raises(TypeError, TtlCache, NoCall(), 5)
for bad in ("5", None, True, [5]):
    assert raises(TypeError, TtlCache, FakeClock(), bad), bad
for bad in (0, -1, -0.5):
    assert raises(ValueError, TtlCache, FakeClock(), bad), bad''',
    solution=r'''def _is_number(value):
    return type(value) in (int, float)


class FakeClock:
    def __init__(self, start=0):
        if not _is_number(start):
            raise TypeError("start must be a number")
        self._now = start

    def now(self):
        return self._now

    def advance(self, seconds):
        if not _is_number(seconds):
            raise TypeError("seconds must be a number")
        if seconds < 0:
            raise ValueError("time cannot move backwards")
        self._now += seconds


class TtlCache:
    def __init__(self, clock, ttl):
        if not callable(getattr(clock, "now", None)):
            raise TypeError("clock needs a now method")
        if not _is_number(ttl):
            raise TypeError("ttl must be a number")
        if ttl <= 0:
            raise ValueError("ttl must be positive")
        self._clock = clock
        self._ttl = ttl
        self._entries = {}

    def _expire(self):
        now = self._clock.now()
        for key in [k for k, (_v, stored) in self._entries.items() if now - stored >= self._ttl]:
            del self._entries[key]

    def put(self, key, value):
        self._entries[key] = (value, self._clock.now())

    def get(self, key):
        self._expire()
        entry = self._entries.get(key)
        return None if entry is None else entry[0]

    def size(self):
        self._expire()
        return len(self._entries)''',
    explanation=r'''If `TtlCache` called `time.time()` itself, the only way to test expiry would be `time.sleep(10)`: slow, and flaky on a loaded CI machine. Passing a **clock** in turns time into an ordinary argument. The cache only calls `clock.now()`, so a test can hand it a `FakeClock`, call `advance(9)` and `advance(1)`, and check the boundary exactly, in no real time at all.

The boundary is a decision, and the tests state it: an entry is dead **at** `ttl`, not after it, so `>=` is the whole rule. `put` on an existing key restarts the timer, and `size()` removes expired entries before counting, otherwise a cache that is never read would report entries that nobody can get. The `Wall` class in the tests is the point of the design: any object with a `now()` method works, so the cache needs no interface class at all.''',
    hints=[
        r'''The cache stores `(value, time_stored)` and compares `clock.now() - time_stored` with `ttl`.''',
        r'''An entry is expired when its age is `>= ttl`, not `> ttl`.''',
        r'''Drop expired entries in both `get` and `size`.''',
    ],
),
P(
    slug='test41-spy-double', title='Testability: Write a Spy Test Double', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build a small test double that records every call, plays scripted answers and failures, and can check what it was called with.',
    related=[
        {'slug': 'csharp40-fake-gateway', 'why': 'A fake gateway built for one service.'},
        {'slug': 'test41-fake-clock-ttl', 'why': 'A different test double, for time.'},
    ],
    statement=r'''A test double lets a test see what the code under test did. Write `Spy`, a callable object that works as a stand-in for any function.

`Spy(returns=(), raises=None)`:

- `returns` is a list or tuple of values. The first call returns the first value, the second call the second, and so on. When the values run out (or none were given) a call returns `None`.
- `raises` is `None` or a dict from a **call number** (starting at `1`) to an exception instance. If the call number is in the dict, that call raises that exception **instead of** returning a value; the call is still recorded, and the value for that number in `returns` is still used up (the answers are by position).
- A wrong type for `returns` or `raises` raises `TypeError`; a key that is not an `int` of at least `1`, or a value that is not an exception instance, raises `ValueError`.

Methods and attributes:

- `spy(*args, **kwargs)` records and answers as above.
- `calls` is a **new list** of `(args, kwargs)` pairs, `args` a tuple and `kwargs` a dict, one per call.
- `call_count` is the number of calls.
- `assert_called_with(*args, **kwargs)` checks the **last** call and raises `AssertionError` if there was no call or if the arguments differ.
- `assert_called_once()` raises `AssertionError` unless the spy was called exactly once.

**Example**

```python
spy = Spy(returns=[10, 20], raises={2: ValueError("boom")})
spy("a")           # 10
spy("b")           # raises ValueError (and the 20 is used up)
spy("c")           # None
spy.call_count     # 3
```''',
    starter=r'''class Spy:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

s = Spy()
assert s.call_count == 0 and s.calls == []
assert s() is None and s(1, 2) is None and s(x=3) is None
assert s.call_count == 3 and s.calls == [((), {}), ((1, 2), {}), ((), {"x": 3})]
t = Spy(returns=[10, 20])
assert t("a") == 10 and t("b") == 20 and t("c") is None and t("d") is None and t.call_count == 4
u = Spy(returns=(1,))
assert u() == 1 and u() is None
boom = ValueError("boom")
v = Spy(returns=[10, 20, 30], raises={2: boom})
assert v("a") == 10
try:
    v("b")
    raise AssertionError("did not raise")
except ValueError as error:
    assert error is boom
assert v("c") == 30 and v("d") is None and v.call_count == 4
assert v.calls == [(("a",), {}), (("b",), {}), (("c",), {}), (("d",), {})]
w = Spy(raises={1: RuntimeError("first"), 3: KeyError("third")})
assert raises(RuntimeError, w) and w() is None and raises(KeyError, w) and w() is None and w.call_count == 4
x = Spy(returns=[1, 2], raises={1: OSError("down")})
assert raises(OSError, x) and x() == 2 and x() is None
given = [5, 6]
plan = {2: KeyError("k")}
planned = Spy(returns=given, raises=plan)
given[0] = 99
given.append(77)
plan[1] = ValueError("late")
plan.pop(2)
assert planned() == 5 and raises(KeyError, planned) and planned() is None
s2 = Spy()
s2("k", n=1)
snap = s2.calls
snap.append("junk")
assert s2.calls == [(("k",), {"n": 1})] and s2.call_count == 1
args_spy = Spy()
args_spy([1, 2], key="v")
assert args_spy.calls[0][0] == ([1, 2],) and args_spy.calls[0][1] == {"key": "v"} and type(args_spy.calls[0][0]) is tuple and type(args_spy.calls[0][1]) is dict
args_spy.calls[0][1]["key"] = "changed"
assert args_spy.calls[0][1] == {"key": "v"}
y = Spy()
assert raises(AssertionError, y.assert_called_with, 1) and raises(AssertionError, y.assert_called_once)
y("a", 1, k=2)
y.assert_called_with("a", 1, k=2)
y.assert_called_once()
assert raises(AssertionError, y.assert_called_with, "a", 1) and raises(AssertionError, lambda: y.assert_called_with("a", 1, k=3)) and raises(AssertionError, lambda: y.assert_called_with("b", 1, k=2)) and raises(AssertionError, y.assert_called_with)
y("z")
y.assert_called_with("z")
assert raises(AssertionError, lambda: y.assert_called_with("a", 1, k=2)) and raises(AssertionError, y.assert_called_once)
z = Spy()
z()
z.assert_called_with()
z.assert_called_once()
errors = Spy(raises={1: ValueError("x")})
assert raises(ValueError, errors, "arg")
errors.assert_called_with("arg")
errors.assert_called_once()
a, b = Spy(returns=[1]), Spy(returns=[1])
a()
assert b.call_count == 0 and b() == 1
for bad in ("ab", 5, None, {"a": 1}, {1, 2}):
    assert raises(TypeError, Spy, bad), bad
for bad in ([1], 5, "x", ValueError("x")):
    assert raises(TypeError, Spy, (), bad), bad
for bad_key in (0, -1, "1", 1.5, None, True):
    assert raises(ValueError, Spy, (), {bad_key: ValueError("x")}), bad_key
for bad_value in (ValueError, "boom", None, 5):
    assert raises(ValueError, Spy, (), {1: bad_value}), bad_value''',
    solution=r'''class Spy:
    def __init__(self, returns=(), raises=None):
        if type(returns) not in (list, tuple):
            raise TypeError("returns must be a list or tuple")
        if raises is not None and type(raises) is not dict:
            raise TypeError("raises must be a dict or None")
        for number, error in (raises or {}).items():
            if type(number) is not int or number < 1:
                raise ValueError("call numbers start at 1")
            if not isinstance(error, BaseException):
                raise ValueError("raises needs exception instances")
        self._returns = list(returns)
        self._raises = dict(raises or {})
        self._calls = []

    def __call__(self, *args, **kwargs):
        self._calls.append((args, dict(kwargs)))
        number = len(self._calls)
        value = self._returns[number - 1] if number <= len(self._returns) else None
        if number in self._raises:
            raise self._raises[number]
        return value

    @property
    def calls(self):
        return [(args, dict(kwargs)) for args, kwargs in self._calls]

    @property
    def call_count(self):
        return len(self._calls)

    def assert_called_with(self, *args, **kwargs):
        if not self._calls:
            raise AssertionError("the spy was never called")
        if self._calls[-1] != (args, kwargs):
            raise AssertionError("last call was " + repr(self._calls[-1]) + ", not " + repr((args, kwargs)))

    def assert_called_once(self):
        if len(self._calls) != 1:
            raise AssertionError("expected one call, got " + str(len(self._calls)))''',
    explanation=r'''The table in the lecture lists four kinds of test double. A **stub** returns canned answers, a **mock** checks calls, and a **spy** records what happened so the test can look afterwards; this class is all three in one, which is why it is small enough to write yourself and why `unittest.mock.Mock` exists.

Three details are easy to get wrong. The scripted answers go **by call number**, so a call that raises still uses up its slot in `returns`. The call is recorded **before** it raises, otherwise a test of "the code retried after an error" would see too few calls. And `calls` hands back copies of the keyword dicts: a double that lets the test edit its own record can hide the very bug it is meant to reveal.''',
    hints=[
        r'''Record the call first, then decide whether to raise or return.''',
        r'''Look up the return value by the call's position, and use `None` when you run past the list.''',
        r'''Return copies from `calls`, including a copy of each kwargs dict.''',
    ],
),
P(
    slug='test41-retry-injected-sleep', title='Testability: Retry With Backoff, Tested Without Waiting', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a retry helper that gets its sleep function as an argument, so a test can check the delays without waiting for them.',
    related=[
        {'slug': 'test41-spy-double', 'why': 'The test double you would use to watch the sleeps.'},
        {'slug': 'lld-testable-retry-client', 'why': 'Another exercise on retrying with rules.'},
    ],
    statement=r'''Write `retry(op, attempts, base_delay, sleep, retry_on=(Exception,))`.

- `op()` takes no arguments. `retry` calls it up to `attempts` times and returns the first value it returns.
- When `op` raises an exception that is an instance of one of the classes in `retry_on` (a tuple of exception classes), `retry` waits and tries again. The wait after the **n**-th failure (n starting at 1) is `base_delay * 2 ** (n - 1)` seconds, and it waits by calling `sleep(delay)`; it never calls any real sleep itself.
- It does **not** sleep after the last failed attempt: it re-raises that last exception instead.
- An exception that is not in `retry_on` goes straight to the caller, with no sleep and no further attempt.
- Validation, before `op` is ever called: `op` and `sleep` must be callable (`TypeError`); `attempts` an `int` of at least `1` (not `bool`; `TypeError` / `ValueError`); `base_delay` an `int` or `float` of at least `0` (not `bool`; `TypeError` / `ValueError`); `retry_on` a non-empty tuple of exception classes (`TypeError` for a wrong type, `ValueError` if empty).

**Example**

```python
sleeps = []
# op fails twice, then returns "ok"
retry(op, attempts=5, base_delay=1, sleep=sleeps.append)   # 'ok'
sleeps                                                    # [1, 2]
```''',
    starter=r'''def retry(op, attempts, base_delay, sleep, retry_on=(Exception,)):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def flaky(failures, error=ConnectionError):
    state = {"calls": 0}
    def op():
        state["calls"] += 1
        if state["calls"] <= failures:
            raise error("fail " + str(state["calls"]))
        return "ok"
    return op, state

sleeps = []
op, state = flaky(0)
assert retry(op, 3, 1, sleeps.append) == "ok" and state["calls"] == 1 and sleeps == []
sleeps = []
op, state = flaky(2)
assert retry(op, 5, 1, sleeps.append) == "ok" and state["calls"] == 3 and sleeps == [1, 2]
sleeps = []
op, state = flaky(4)
assert retry(op, 5, 0.5, sleeps.append) == "ok" and state["calls"] == 5 and sleeps == [0.5, 1.0, 2.0, 4.0]
sleeps = []
op, state = flaky(1)
assert retry(op, 2, 3, sleeps.append) == "ok" and sleeps == [3]
sleeps = []
op, state = flaky(10)
try:
    retry(op, 3, 1, sleeps.append)
    raise AssertionError("no error")
except ConnectionError as error:
    assert str(error) == "fail 3"
assert state["calls"] == 3 and sleeps == [1, 2]
sleeps = []
op, state = flaky(10)
assert raises(ConnectionError, retry, op, 1, 1, sleeps.append) and state["calls"] == 1 and sleeps == []
sleeps = []
op, state = flaky(3)
assert raises(ConnectionError, retry, op, 3, 0, sleeps.append) and sleeps == [0, 0]
sleeps = []
op, state = flaky(2, error=ValueError)
assert raises(ValueError, retry, op, 5, 1, sleeps.append, (ConnectionError,)) and state["calls"] == 1 and sleeps == []
sleeps = []
op, state = flaky(2, error=TimeoutError)
assert retry(op, 5, 1, sleeps.append, (ConnectionError, TimeoutError)) == "ok" and sleeps == [1, 2]
sleeps = []
op, state = flaky(1, error=ConnectionResetError)
assert retry(op, 3, 1, sleeps.append, (ConnectionError,)) == "ok" and sleeps == [1]
sleeps = []
op, state = flaky(1, error=KeyboardInterrupt)
assert raises(KeyboardInterrupt, retry, op, 3, 1, sleeps.append) and sleeps == [] and state["calls"] == 1
sleeps = []
assert retry(lambda: None, 3, 1, sleeps.append) is None and retry(lambda: 0, 3, 1, sleeps.append) == 0 and sleeps == []
seq = iter([ValueError("a"), "value"])
def op_seq():
    item = next(seq)
    if isinstance(item, Exception):
        raise item
    return item
assert retry(op_seq, 2, 7, lambda s: None, (ValueError,)) == "value"
ints = []
op, state = flaky(3)
assert retry(op, 4, 2, ints.append) == "ok" and ints == [2, 4, 8] and all(type(x) is int for x in ints)
calls = []
def order_op():
    calls.append("op")
    if calls.count("op") < 3:
        raise OSError("x")
    return "done"
def order_sleep(seconds):
    calls.append("sleep")
assert retry(order_op, 3, 1, order_sleep, (OSError,)) == "done" and calls == ["op", "sleep", "op", "sleep", "op"]
touched = []
for args in ((None, 3, 1, touched.append), (lambda: 1, 3, 1, None), (lambda: 1, 3, 1, 5), ("op", 3, 1, touched.append), (lambda: 1, "3", 1, touched.append), (lambda: 1, 3.0, 1, touched.append), (lambda: 1, True, 1, touched.append), (lambda: 1, None, 1, touched.append)):
    assert raises(TypeError, retry, *args), args
for args in ((lambda: 1, 0, 1, touched.append), (lambda: 1, -2, 1, touched.append), (lambda: 1, 3, -1, touched.append), (lambda: 1, 3, -0.5, touched.append)):
    assert raises(ValueError, retry, *args), args
for bad in ("1", None, True, [1]):
    assert raises(TypeError, retry, lambda: 1, 3, bad, touched.append), bad
for bad in (ValueError, [ValueError], "ValueError", None, (ValueError, "x"), (5,), (int,), (len,)):
    assert raises(TypeError, retry, lambda: 1, 3, 1, touched.append, bad), bad
assert raises(ValueError, retry, lambda: 1, 3, 1, touched.append, ())
ran = []
assert raises(TypeError, retry, lambda: ran.append(1), "3", 1, touched.append) and ran == [] and touched == []''',
    solution=r'''def retry(op, attempts, base_delay, sleep, retry_on=(Exception,)):
    if not callable(op) or not callable(sleep):
        raise TypeError("op and sleep must be callable")
    if type(attempts) is not int:
        raise TypeError("attempts must be an int")
    if attempts < 1:
        raise ValueError("attempts must be at least 1")
    if type(base_delay) not in (int, float):
        raise TypeError("base_delay must be a number")
    if base_delay < 0:
        raise ValueError("base_delay must not be negative")
    if type(retry_on) is not tuple or not all(isinstance(c, type) and issubclass(c, BaseException) for c in retry_on):
        raise TypeError("retry_on must be a tuple of exception classes")
    if not retry_on:
        raise ValueError("retry_on must not be empty")
    for attempt in range(1, attempts + 1):
        try:
            return op()
        except retry_on:
            if attempt == attempts:
                raise
            sleep(base_delay * 2 ** (attempt - 1))''',
    explanation=r'''A retry with a real `time.sleep` is untestable: three retries with a 1 s base would make the test take 7 seconds, and the test could not even see **which** delays were used. Passing `sleep` in makes the delays plain data (`sleeps == [1, 2]`), and a test of five attempts runs in microseconds. In production you pass `time.sleep`; in a test you pass `list.append`.

The loop has two subtle rules. The exception on the last attempt is re-raised with a bare `raise` (so the traceback is the original one) **before** any sleep, because waiting after the final failure only delays the error. And the `except` clause catches only `retry_on`, so a `KeyboardInterrupt` or a `ValueError` from a bug is never retried: retrying is for faults that may go away, not for mistakes that will not.''',
    hints=[
        r'''Loop over the attempt numbers; on a retryable error, re-raise if it was the last attempt, otherwise sleep and go on.''',
        r'''The delay after failure n is `base_delay * 2 ** (n - 1)`.''',
        r'''`except retry_on:` accepts a tuple of classes directly.''',
    ],
),
]
