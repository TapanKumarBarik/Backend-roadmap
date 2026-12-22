# LLD 25.11 (Decorator): priced items wrapped by extras, discounts and tax, a rate-limiting function decorator, and stackable stream wrappers that delegate the whole interface.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-11-decorator.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/11-decorator/README.md'

PROBLEMS = [
P(
    slug='decorator-priced-wrappers', title='Decorator: Extras, Discounts and Tax Where the Order Matters', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Wrap a priced item in Extra, PercentOff and Tax layers that share the item interface, with integer cents and a described, order-dependent total.',
    related=[
        {'slug': 'lld-text-decorators', 'why': 'Wrappers around text instead of money.'},
        {'slug': 'lld-checkout-discounts', 'why': 'Discounts as pluggable parts.'},
    ],
    statement=r'''A **priced thing** has two methods: `description()` and `cost()` (an `int` number of cents). Write the base `Item(name, cents)` and three wrappers that are themselves priced things:

- `Item(name, cents)`: `name` a non-empty `str`, `cents` an `int` of at least 0 (not `bool`), else `ValueError`. `description()` is the name, `cost()` the cents.
- `Extra(inner, name, cents)`: adds `cents`. Its description is `inner.description() + " + " + name`.
- `PercentOff(inner, pct)`: `pct` an `int` from 0 to 100. The cost is `inner.cost()` minus the discount, where the discount is `pct` percent of the inner cost **rounded half up** in whole cents (`(cost * pct + 50) // 100`). The description is `inner.description() + " (-<pct>%)"`.
- `Tax(inner, pct)`: `pct` an `int` from 0 to 100. The cost is the inner cost plus the tax, the tax being rounded half up in the same way. The description is `inner.description() + " (+<pct>% tax)"`.

Every wrapper must check that `inner` has callable `description` and `cost` (`TypeError`), and must not change `inner`: asking the inner thing for its cost afterwards gives the same answer. Wrappers can be stacked in any order and any depth, and **the order changes the result**.

**Example**

```python
Tax(PercentOff(Extra(Item("Tea", 1000), "milk", 200), 10), 10).cost()   # 1188
```''',
    starter=r'''class Item:
    ...


class Extra:
    ...


class PercentOff:
    ...


class Tax:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

tea = Item("Tea", 1000)
assert tea.description() == "Tea" and tea.cost() == 1000
milk = Extra(tea, "milk", 200)
assert milk.description() == "Tea + milk" and milk.cost() == 1200 and tea.cost() == 1000 and tea.description() == "Tea"
off = PercentOff(milk, 10)
assert off.description() == "Tea + milk (-10%)" and off.cost() == 1080 and milk.cost() == 1200
taxed = Tax(off, 10)
assert taxed.description() == "Tea + milk (-10%) (+10% tax)" and taxed.cost() == 1188 and off.cost() == 1080
other_order = PercentOff(Tax(milk, 10), 10)
assert other_order.cost() == 1188 and other_order.description() == "Tea + milk (+10% tax) (-10%)"
a = Tax(Extra(Item("X", 1005), "y", 0), 10).cost()
b = Extra(Tax(Item("X", 1005), 10), "y", 0).cost()
assert a == b == 1106
c = Extra(Tax(Item("X", 1000), 10), "z", 5).cost()
d = Tax(Extra(Item("X", 1000), "z", 5), 10).cost()
assert c == 1105 and d == 1106 and c != d
assert PercentOff(Item("p", 1010), 5).cost() == 1010 - 51 and PercentOff(Item("p", 1000), 5).cost() == 950
assert PercentOff(Item("p", 10), 5).cost() == 10 - 1 and PercentOff(Item("p", 9), 5).cost() == 9 and PercentOff(Item("p", 1), 50).cost() == 0
assert Tax(Item("p", 1010), 5).cost() == 1010 + 51 and Tax(Item("p", 9), 5).cost() == 9 and Tax(Item("p", 10), 5).cost() == 11
assert PercentOff(Item("p", 333), 100).cost() == 0 and PercentOff(Item("p", 333), 0).cost() == 333
assert Tax(Item("p", 333), 100).cost() == 666 and Tax(Item("p", 333), 0).cost() == 333
assert Item("free", 0).cost() == 0 and Extra(Item("free", 0), "e", 0).cost() == 0
stacked = Item("Cake", 500)
for i in range(3):
    stacked = Extra(stacked, "n%d" % i, 100)
assert stacked.cost() == 800 and stacked.description() == "Cake + n0 + n1 + n2"
class Custom:
    def description(self):
        return "custom"
    def cost(self):
        return 77
assert Extra(Custom(), "e", 3).cost() == 80 and Tax(Custom(), 100).description() == "custom (+100% tax)" and PercentOff(Custom(), 50).cost() == 38
calls = []
class Counting:
    def description(self):
        return "c"
    def cost(self):
        calls.append(1)
        return 100
Tax(PercentOff(Counting(), 10), 10).cost()
assert len(calls) == 1
for bad in ("", 5, None):
    assert raises(ValueError, Item, bad, 1) and raises(ValueError, Extra, tea, bad, 1), bad
for bad in (-1, 1.5, True, "5", None):
    assert raises(ValueError, Item, "n", bad) and raises(ValueError, Extra, tea, "n", bad), bad
for bad in (-1, 101, 1.5, True, "5", None):
    assert raises(ValueError, PercentOff, tea, bad) and raises(ValueError, Tax, tea, bad), bad
for bad in (object(), None, 5, "tea"):
    assert raises(TypeError, Extra, bad, "n", 1) and raises(TypeError, PercentOff, bad, 10) and raises(TypeError, Tax, bad, 10), bad
class OnlyCost:
    def cost(self):
        return 1
class WeirdCost:
    description = lambda self: "w"
    cost = 5
assert raises(TypeError, Extra, OnlyCost(), "n", 1) and raises(TypeError, Tax, WeirdCost(), 10)''',
    solution=r'''def _inner(thing):
    if not callable(getattr(thing, "description", None)) or not callable(getattr(thing, "cost", None)):
        raise TypeError("the wrapped thing needs description and cost methods")
    return thing


def _cents(value):
    if type(value) is not int or value < 0:
        raise ValueError("cents must be an int of at least 0")
    return value


def _pct(value):
    if type(value) is not int or not 0 <= value <= 100:
        raise ValueError("pct must be an int from 0 to 100")
    return value


def _share(cost, pct):
    return (cost * pct + 50) // 100


class Item:
    def __init__(self, name, cents):
        if type(name) is not str or not name:
            raise ValueError("name must be a non-empty string")
        self._name = name
        self._cents = _cents(cents)

    def description(self):
        return self._name

    def cost(self):
        return self._cents


class Extra:
    def __init__(self, inner, name, cents):
        if type(name) is not str or not name:
            raise ValueError("name must be a non-empty string")
        self._inner = _inner(inner)
        self._name = name
        self._cents = _cents(cents)

    def description(self):
        return self._inner.description() + " + " + self._name

    def cost(self):
        return self._inner.cost() + self._cents


class PercentOff:
    def __init__(self, inner, pct):
        self._inner = _inner(inner)
        self._pct = _pct(pct)

    def description(self):
        return self._inner.description() + " (-" + str(self._pct) + "%)"

    def cost(self):
        cost = self._inner.cost()
        return cost - _share(cost, self._pct)


class Tax:
    def __init__(self, inner, pct):
        self._inner = _inner(inner)
        self._pct = _pct(pct)

    def description(self):
        return self._inner.description() + " (+" + str(self._pct) + "% tax)"

    def cost(self):
        cost = self._inner.cost()
        return cost + _share(cost, self._pct)''',
    explanation=r'''Each wrapper has the same two methods as the thing it wraps, so a caller holding a `Tax(PercentOff(Extra(Item(...))))` cannot tell it from a plain `Item`. A wrapper does one job and asks `inner` for the rest, and it asks **once**: the `Counting` test pins that a stack of three layers makes one call down, not three.

The order is part of the design. Taking 10% off and then adding 10% tax is not the same as the other way round, because each percentage applies to a different base, and the test that compares `c` and `d` shows the same effect with an extra added before or after tax. Money is in integer cents with one explicit rounding rule (`(cost * pct + 50) // 100`, half up), so there is no float to drift and the rule is the same in both wrappers.''',
    hints=[
        r'''Each wrapper keeps `inner` and implements the same two methods by calling `inner` and changing the answer.''',
        r'''Write the rounding once: `(cost * pct + 50) // 100`, and use it in both percent wrappers.''',
        r'''Call `inner.cost()` once per `cost()` call and keep it in a variable.''',
    ],
),
P(
    slug='decorator-rate-limited', title='Decorator: A Rate Limit as a Function Decorator', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a decorator factory that allows at most N calls in a sliding window, with an injected clock, kept function metadata and a reset.',
    related=[
        {'slug': 'retry-logging-decorators', 'why': 'More function decorators that add behaviour around a call.'},
        {'slug': 'python-decorators-and-closures', 'why': 'Closures behind a decorator.'},
    ],
    statement=r'''Write `RateLimitExceeded` (a subclass of `RuntimeError`) and the decorator factory `rate_limited(max_calls, per_seconds, clock)`.

- `max_calls` is an `int` of at least 1 (not `bool`), `per_seconds` an `int` or `float` greater than 0 (not `bool`), both else `ValueError`; `clock` must be callable, else `TypeError`. These are checked when `rate_limited(...)` is called, not on the first call.
- `@rate_limited(2, 10, clock)` wraps a function. A call at time `t = clock()` is **allowed** if fewer than `max_calls` allowed calls happened in the window **after `t - per_seconds`** (a call made exactly `per_seconds` ago no longer counts). An allowed call is recorded and the function is called; its result is returned. A call that is not allowed raises `RateLimitExceeded` **without calling the function** and is not recorded.
- Call the clock **once** per call of the wrapper.
- If the wrapped function raises, the call still counts (it was allowed) and the exception propagates.
- The wrapper keeps the function's `__name__` and `__doc__`, and passes every argument through.
- `wrapper.reset()` forgets all recorded calls.

**Example**

```python
@rate_limited(2, 10, clock)
def ping(): ...
# calls at t=0 and t=5 are allowed, a call at t=9 is refused, a call at t=10 is allowed again
```''',
    starter=r'''class RateLimitExceeded(RuntimeError):
    pass


def rate_limited(max_calls, per_seconds, clock):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Clock:
    def __init__(self):
        self.now = 0.0
        self.reads = 0
    def __call__(self):
        self.reads += 1
        return self.now

assert issubclass(RateLimitExceeded, RuntimeError)
clock = Clock()
seen = []

@rate_limited(2, 10, clock)
def ping(label="x", *, times=1):
    """Say hi."""
    seen.append((label, times))
    return label * times

assert ping.__name__ == "ping" and ping.__doc__ == "Say hi."
assert ping() == "x" and ping("ab", times=2) == "abab" and seen == [("x", 1), ("ab", 2)]
clock.now = 5
assert raises(RateLimitExceeded, ping) and len(seen) == 2
clock.now = 9.99
assert raises(RateLimitExceeded, ping) and len(seen) == 2
clock.now = 10
assert ping("c") == "c" and len(seen) == 3
clock.now = 10.5
assert ping("d") == "d" and len(seen) == 4
clock.now = 11
assert raises(RateLimitExceeded, ping) and len(seen) == 4
clock.now = 20
assert ping("e") == "e"
clock.now = 20.5
assert ping("f") == "f" and len(seen) == 6
assert raises(RateLimitExceeded, ping) and len(seen) == 6
ping.reset()
assert ping("g") == "g" and ping("h") == "h" and raises(RateLimitExceeded, ping)
clock2 = Clock()
reads_before = clock2.reads
@rate_limited(1, 1, clock2)
def one():
    return 1
assert clock2.reads == reads_before == 0
one()
assert clock2.reads == 1
raises(RateLimitExceeded, one)
assert clock2.reads == 2
clock2.now = 1
assert one() == 1 and clock2.reads == 3
class Boom(Exception):
    pass
clock3 = Clock()
@rate_limited(2, 100, clock3)
def risky(fail):
    if fail:
        raise Boom()
    return "ok"
assert raises(Boom, risky, True) and raises(Boom, risky, True) and raises(RateLimitExceeded, risky, False)
clock4 = Clock()
@rate_limited(3, 1.5, clock4)
def tick():
    return "t"
for t in (0, 0.5, 1.0):
    clock4.now = t
    assert tick() == "t"
clock4.now = 1.4
assert raises(RateLimitExceeded, tick)
clock4.now = 1.5
assert tick() == "t"
clock4.now = 2.0
assert tick() == "t"
clock4.now = 2.1
assert raises(RateLimitExceeded, tick)
clock5 = Clock()
@rate_limited(1, 5, clock5)
def a():
    return "a"
@rate_limited(1, 5, clock5)
def b():
    return "b"
assert a() == "a" and b() == "b" and raises(RateLimitExceeded, a) and raises(RateLimitExceeded, b)
for bad in (0, -1, True, 2.0, "2", None):
    assert raises(ValueError, rate_limited, bad, 10, clock), bad
for bad in (0, -1, True, "5", None, False):
    assert raises(ValueError, rate_limited, 2, bad, clock), bad
for bad in (None, 5, "clock"):
    assert raises(TypeError, rate_limited, 2, 10, bad), bad
assert raises(ValueError, rate_limited, 0, 10, None)''',
    solution=r'''from functools import wraps


class RateLimitExceeded(RuntimeError):
    pass


def rate_limited(max_calls, per_seconds, clock):
    if type(max_calls) is not int or max_calls < 1:
        raise ValueError("max_calls must be an int of at least 1")
    if type(per_seconds) not in (int, float) or not per_seconds > 0:
        raise ValueError("per_seconds must be a number greater than 0")
    if not callable(clock):
        raise TypeError("clock must be callable")

    def decorate(func):
        times = []

        @wraps(func)
        def wrapper(*args, **kwargs):
            now = clock()
            times[:] = [t for t in times if t > now - per_seconds]
            if len(times) >= max_calls:
                raise RateLimitExceeded("rate limit exceeded")
            times.append(now)
            return func(*args, **kwargs)

        wrapper.reset = times.clear
        return wrapper

    return decorate''',
    explanation=r'''A function decorator is a closure: `rate_limited(...)` checks its settings and returns `decorate`, which gives each wrapped function its **own** `times` list, so two decorated functions (`a` and `b` above) do not share a limit even when they share a clock. The window is sliding: old timestamps are dropped on every call, with `t > now - per_seconds` deciding that a call made exactly `per_seconds` ago is out.

The clock is a parameter so the behaviour can be tested without sleeping, and it is read once per call so a clock that moves between two reads cannot make the two decisions disagree. `functools.wraps` keeps `__name__` and `__doc__`, which is what keeps tracebacks and help readable. The call is recorded **before** the function runs, so a function that raises still used its slot.''',
    hints=[
        r'''Keep a list of timestamps of allowed calls inside the decorator; drop the ones that are too old before counting.''',
        r'''Read `clock()` once at the start of the wrapper and use that value for the whole decision.''',
        r'''`@wraps(func)` copies the name and the docstring; `wrapper.reset = times.clear` gives you the reset.''',
    ],
),
P(
    slug='decorator-stream-wrappers', title='Decorator: Stackable Stream Wrappers That Delegate Everything', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a memory stream and three wrappers (upper-case, counting, buffered) that stack in any order and pass flush, close and the closed state through.',
    related=[
        {'slug': 'lld-text-decorators', 'why': 'Stackable wrappers for text.'},
        {'slug': 'lld-request-middleware', 'why': 'Wrappers in a pipeline.'},
    ],
    statement=r'''A **stream** has `write(text)`, `flush()`, `close()`, `getvalue()` and a read-only property `closed`. Write a base stream and three wrappers that are streams too.

- `MemoryStream()`: `write(text)` appends `text` and returns `len(text)`; `text` must be a `str` (`TypeError`). `flush()` does nothing. `close()` marks it closed (calling it again is fine). Writing or flushing a closed stream raises `ValueError`. `getvalue()` returns everything written.
- `UpperStream(inner)`: `write` sends `text.upper()` to `inner` and returns `len(text)`.
- `CountingStream(inner)`: has an attribute `count`, the total number of characters **successfully** written through it (a write that fails does not count). `write` returns `len(text)`.
- `BufferedStream(inner, size)`: `size` is an `int` of at least 1 (not `bool`, else `ValueError`). `write` keeps the text in a buffer and, once the buffer holds **at least `size`** characters, writes the whole buffer to `inner` at once; it returns `len(text)`. `flush()` writes whatever is in the buffer to `inner` and then calls `inner.flush()`. `close()` flushes and then closes `inner`. Writing to a closed buffered stream raises `ValueError` and buffers nothing.
- Every wrapper checks that `inner` has the five members (`TypeError`) and **passes through** `flush`, `close`, `getvalue` and `closed` to `inner` unless it has its own behaviour (as `BufferedStream` does for `flush` and `close`).

**Example**

```python
s = CountingStream(UpperStream(MemoryStream()))
s.write("abc")
s.getvalue(), s.count     # ('ABC', 3)
```''',
    starter=r'''class MemoryStream:
    ...


class UpperStream:
    ...


class CountingStream:
    ...


class BufferedStream:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

m = MemoryStream()
assert (m.write("ab") == 2 and m.write("") == 0 and m.write("c") == 1 and m.getvalue() == "abc" and m.closed is False) and (m.flush() is None)
m.close()
m.close()
assert (m.closed is True and m.getvalue() == "abc" and raises(ValueError, m.write, "x") and raises(ValueError, m.flush)) and (raises(TypeError, MemoryStream().write, 5) and raises(TypeError, MemoryStream().write, None) and raises(TypeError, MemoryStream().write, b"x"))
s = CountingStream(UpperStream(MemoryStream()))
assert s.count == 0 and s.write("abc") == 3 and s.write("d\u00e9") == 2 and s.getvalue() == "ABCD\u00c9" and s.count == 5
inner_count = CountingStream(MemoryStream())
t = UpperStream(inner_count)
t.write("abc")
assert (t.getvalue() == "ABC" and inner_count.count == 3) and (s.closed is False)
s.close()
assert (s.closed is True and raises(ValueError, s.write, "x") and s.count == 5 and raises(ValueError, s.flush)) and (t.closed is False and inner_count.closed is False)
t.close()
assert t.closed is True and inner_count.closed is True
u = UpperStream(MemoryStream())
assert raises(TypeError, u.write, 5) and u.getvalue() == ""
c = CountingStream(MemoryStream())
assert raises(TypeError, c.write, 5) and c.count == 0
mem = MemoryStream()
b = BufferedStream(mem, 5)
assert (b.write("ab") == 2 and b.write("cd") == 2 and mem.getvalue() == "" and b.getvalue() == "") and (b.write("e") == 1 and mem.getvalue() == "abcde" and b.getvalue() == "abcde")
b.write("xy")
assert mem.getvalue() == "abcde"
b.flush()
assert mem.getvalue() == "abcdexy"
b.flush()
assert mem.getvalue() == "abcdexy"
b.write("123456789")
assert mem.getvalue() == "abcdexy123456789"
b.write("q")
assert mem.getvalue() == "abcdexy123456789"
b.close()
assert (mem.getvalue() == "abcdexy123456789q" and mem.closed is True and b.closed is True) and (raises(ValueError, b.write, "z") and mem.getvalue() == "abcdexy123456789q")
mem2 = MemoryStream()
b2 = BufferedStream(mem2, 3)
b2.write("ab")
b2.close()
assert mem2.getvalue() == "ab" and b2.closed is True
b2.close()
assert raises(ValueError, b2.flush)
class Spy(MemoryStream):
    def __init__(self):
        super().__init__()
        self.log = []
    def write(self, text):
        self.log.append(("write", text))
        return super().write(text)
    def flush(self):
        self.log.append(("flush",))
        super().flush()
    def close(self):
        self.log.append(("close",))
        super().close()
spy = Spy()
bs = BufferedStream(spy, 4)
bs.write("ab")
bs.write("cd")
bs.write("e")
bs.flush()
bs.close()
assert spy.log == [("write", "abcd"), ("write", "e"), ("flush",), ("flush",), ("close",)]
spy2 = Spy()
BufferedStream(spy2, 4).close()
assert spy2.log[-1] == ("close",) and ("write", "") not in spy2.log
spy3 = Spy()
cs = CountingStream(spy3)
cs.write("a")
cs.flush()
cs.close()
assert spy3.log == [("write", "a"), ("flush",), ("close",)]
spy4 = Spy()
us = UpperStream(spy4)
us.flush()
us.close()
assert spy4.log == [("flush",), ("close",)]
mem5 = MemoryStream()
stack = CountingStream(BufferedStream(UpperStream(mem5), 4))
stack.write("ab")
stack.write("cd")
stack.write("e")
assert mem5.getvalue() == "ABCD" and stack.count == 5 and stack.getvalue() == "ABCD"
stack.close()
assert mem5.getvalue() == "ABCDE" and stack.closed is True and mem5.closed is True
mem6 = MemoryStream()
stack2 = UpperStream(BufferedStream(CountingStream(mem6), 2))
stack2.write("a")
assert mem6.getvalue() == "" and stack2.write("b") == 1 and mem6.getvalue() == "AB"
done = BufferedStream(MemoryStream(), 1)
done.close()
assert raises(ValueError, done.write, "x")
for bad in (0, -1, True, 1.5, "2", None):
    assert raises(ValueError, BufferedStream, MemoryStream(), bad), bad
for wrapper in (UpperStream, CountingStream):
    for bad in (object(), None, 5, "stream"):
        assert raises(TypeError, wrapper, bad), bad
mem7 = MemoryStream()
bad_write = BufferedStream(mem7, 4)
assert raises(TypeError, bad_write.write, 5) and raises(TypeError, bad_write.write, None)
bad_write.write("ab")
bad_write.flush()
assert (mem7.getvalue() == "ab") and (raises(TypeError, BufferedStream, object(), 3))
for missing in ("write", "flush", "close", "getvalue"):
    parts = {"write": lambda self, text: 0, "flush": lambda self: None, "close": lambda self: None, "getvalue": lambda self: "", "closed": False}
    del parts[missing]
    partial = type("Partial", (), parts)()
    assert raises(TypeError, UpperStream, partial) and raises(TypeError, CountingStream, partial) and raises(TypeError, BufferedStream, partial, 2), missing
class NotCallable:
    write = flush = close = getvalue = 5
    closed = False
assert raises(TypeError, UpperStream, NotCallable())
class Partial:
    def write(self, text): return 0
    def flush(self): pass
    def close(self): pass
    def getvalue(self): return ""
assert raises(TypeError, UpperStream, Partial()) and raises(TypeError, BufferedStream, Partial(), 2)''',
    solution=r'''_MEMBERS = ("write", "flush", "close", "getvalue")


class MemoryStream:
    def __init__(self):
        self._parts = []
        self._closed = False

    @property
    def closed(self):
        return self._closed

    def write(self, text):
        if self._closed:
            raise ValueError("stream is closed")
        if type(text) is not str:
            raise TypeError("text must be a string")
        self._parts.append(text)
        return len(text)

    def flush(self):
        if self._closed:
            raise ValueError("stream is closed")

    def close(self):
        self._closed = True

    def getvalue(self):
        return "".join(self._parts)


class _Wrapper:
    def __init__(self, inner):
        if any(not callable(getattr(inner, name, None)) for name in _MEMBERS) or not hasattr(inner, "closed"):
            raise TypeError("the inner stream needs write, flush, close, getvalue and closed")
        self._inner = inner

    @property
    def closed(self):
        return self._inner.closed

    def flush(self):
        self._inner.flush()

    def close(self):
        self._inner.close()

    def getvalue(self):
        return self._inner.getvalue()


class UpperStream(_Wrapper):
    def write(self, text):
        if type(text) is not str:
            raise TypeError("text must be a string")
        self._inner.write(text.upper())
        return len(text)


class CountingStream(_Wrapper):
    def __init__(self, inner):
        super().__init__(inner)
        self.count = 0

    def write(self, text):
        self._inner.write(text)
        self.count += len(text)
        return len(text)


class BufferedStream(_Wrapper):
    def __init__(self, inner, size):
        super().__init__(inner)
        if type(size) is not int or size < 1:
            raise ValueError("size must be an int of at least 1")
        self._size = size
        self._buffer = []
        self._held = 0

    def write(self, text):
        if self.closed:
            raise ValueError("stream is closed")
        if type(text) is not str:
            raise TypeError("text must be a string")
        self._buffer.append(text)
        self._held += len(text)
        if self._held >= self._size:
            self._drain()
        return len(text)

    def _drain(self):
        if self._buffer:
            text = "".join(self._buffer)
            self._buffer = []
            self._held = 0
            self._inner.write(text)

    def flush(self):
        self._drain()
        self._inner.flush()

    def close(self):
        if not self.closed:
            self.flush()
        self._inner.close()''',
    explanation=r'''A wrapper that only forwards `write` is a half decorator: the day someone calls `close()` or reads `closed` on the outer object they would get the wrong answer. `_Wrapper` forwards the **whole** interface once, and each decorator overrides only what it changes: `UpperStream` and `CountingStream` change `write`; `BufferedStream` changes `write`, `flush` and `close`, because it holds data that the inner stream has not seen.

The details are where a wrapper goes wrong. `CountingStream` counts **after** the inner write succeeds, so a write to a closed stream does not change `count`. `BufferedStream.close()` flushes first and only if the stream is still open (closing twice is fine, and the second close must not try to write). And the order of the stack matters: the same three wrappers give a different `getvalue()` in the middle of a write depending on which one is outermost.''',
    hints=[
        r'''Put `closed`, `flush`, `close` and `getvalue` forwarding in a shared base class.''',
        r'''Count characters only after the inner `write` returned without raising.''',
        r'''The buffered stream writes the joined buffer to `inner` once the held length reaches `size`; `close` must flush before it closes `inner`.''',
    ],
),
]
