# LLD 25.7 (Object Pool): a bounded pool with leases, a buffer pool with size classes, and an audit of an acquire/release log.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-07-object-pool.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/07-object-pool/README.md'

PROBLEMS = [
P(
    slug='pool-bounded-lease', title='Object Pool: A Bounded Pool With a Lease', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Create items lazily up to a limit, reuse the most recently released one, reject a second release, and give the item back even when the work fails.',
    related=[
        {'slug': 'lld-object-pool', 'why': 'The plain acquire and release version.'},
        {'slug': 'python-context-manager-pool', 'why': 'Another pool used through with.'},
    ],
    statement=r'''Write `PoolExhausted` (a subclass of `RuntimeError`) and `Pool(factory, max_size, reset=None)`.

- `factory` must be callable (`TypeError`); `max_size` is an `int` of at least 1, not a `bool` (`ValueError`); `reset` is `None` or callable (`TypeError`).
- `acquire()`: if an idle item exists, return the **most recently released** one; otherwise, if fewer than `max_size` items were created, call `factory()` and return the new item; otherwise raise `PoolExhausted`. Items are created **lazily**, only when needed. If `factory` raises, the error propagates and nothing is counted.
- `release(item)`: the item must be one that is **currently acquired** (checked by identity, not equality; items may be equal lists). Otherwise raise `ValueError`, so a second release of the same item fails. If `reset` was given, call `reset(item)` first and then make the item idle. If `reset` raises, the error propagates and the item is **discarded**: it is not idle again and it no longer counts as created.
- `lease()` is a context manager (`with pool.lease() as item:`): it acquires, yields the item, and releases it when the block ends, **also when the block raises** (the exception still propagates).
- `stats()` returns `{"created": n, "in_use": n, "idle": n}`.

**Example**

```python
pool = Pool(lambda: [], 2)
with pool.lease() as item:
    item.append(1)
pool.stats()   # {'created': 1, 'in_use': 0, 'idle': 1}
```''',
    starter=r'''class PoolExhausted(RuntimeError):
    pass


class Pool:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

made = []
def factory():
    item = ["conn", len(made)]
    made.append(item)
    return item

assert issubclass(PoolExhausted, RuntimeError)
pool = Pool(factory, 2)
assert pool.stats() == {"created": 0, "in_use": 0, "idle": 0} and made == []
a = pool.acquire()
assert made == [a] and pool.stats() == {"created": 1, "in_use": 1, "idle": 0}
b = pool.acquire()
assert b is not a and pool.stats() == {"created": 2, "in_use": 2, "idle": 0}
assert raises(PoolExhausted, pool.acquire) and len(made) == 2
pool.release(a)
pool.release(b)
assert pool.stats() == {"created": 2, "in_use": 0, "idle": 2}
assert pool.acquire() is b and pool.acquire() is a
assert raises(PoolExhausted, pool.acquire)
pool.release(a)
assert raises(ValueError, pool.release, a)
assert raises(ValueError, pool.release, ["conn", 99])
assert raises(ValueError, pool.release, ["conn", 1])
assert pool.stats() == {"created": 2, "in_use": 1, "idle": 1}
pool.release(b)
assert len(made) == 2 and pool.stats() == {"created": 2, "in_use": 0, "idle": 2}
pool2 = Pool(list, 3)
x, y = pool2.acquire(), pool2.acquire()
assert x == y and x is not y
assert raises(ValueError, pool2.release, [])
pool2.release(y)
assert raises(ValueError, pool2.release, x.copy()) and pool2.stats()["in_use"] == 1
pool2.release(x)
assert pool2.acquire() is x
with pool2.lease() as item:
    assert item is not x and pool2.stats()["in_use"] == 2
    item.append("used")
assert pool2.stats() == {"created": 2, "in_use": 1, "idle": 1}
class Boom(Exception):
    pass
def failing_block():
    with pool2.lease():
        raise Boom()
assert raises(Boom, failing_block) and pool2.stats() == {"created": 2, "in_use": 1, "idle": 1}
with pool2.lease() as again:
    assert again == ["used"]
cleared = []
pool3 = Pool(list, 1, reset=lambda item: (cleared.append(len(item)), item.clear()))
with pool3.lease() as item:
    item.extend([1, 2, 3])
assert cleared == [3] and pool3.acquire() == []
calls = []
def bad_factory():
    calls.append(1)
    if len(calls) == 1:
        raise OSError("down")
    return object()
pool4 = Pool(bad_factory, 1)
assert raises(OSError, pool4.acquire) and pool4.stats() == {"created": 0, "in_use": 0, "idle": 0}
assert pool4.acquire() is not None and pool4.stats()["created"] == 1
def strict_reset(item):
    raise KeyError("dirty")
pool5 = Pool(object, 1, reset=strict_reset)
only = pool5.acquire()
assert raises(KeyError, pool5.release, only) and pool5.stats() == {"created": 0, "in_use": 0, "idle": 0}
assert pool5.acquire() is not only
assert raises(ValueError, pool5.release, only)
for bad in (0, -1, True, 2.0, "2", None):
    assert raises(ValueError, Pool, factory, bad), bad
assert raises(TypeError, Pool, "no", 1) and raises(TypeError, Pool, None, 1) and raises(TypeError, Pool, factory, 1, "reset")''',
    solution=r'''from contextlib import contextmanager


class PoolExhausted(RuntimeError):
    pass


class Pool:
    def __init__(self, factory, max_size, reset=None):
        if not callable(factory):
            raise TypeError("factory must be callable")
        if type(max_size) is not int or max_size < 1:
            raise ValueError("max_size must be an int of at least 1")
        if reset is not None and not callable(reset):
            raise TypeError("reset must be callable")
        self._factory = factory
        self._max = max_size
        self._reset = reset
        self._idle = []
        self._out = {}
        self._created = 0

    def acquire(self):
        if self._idle:
            item = self._idle.pop()
        elif self._created < self._max:
            item = self._factory()
            self._created += 1
        else:
            raise PoolExhausted("pool exhausted")
        self._out[id(item)] = item
        return item

    def release(self, item):
        if id(item) not in self._out or self._out[id(item)] is not item:
            raise ValueError("not acquired from this pool")
        del self._out[id(item)]
        if self._reset is not None:
            try:
                self._reset(item)
            except Exception:
                self._created -= 1
                raise
        self._idle.append(item)

    @contextmanager
    def lease(self):
        item = self.acquire()
        try:
            yield item
        finally:
            self.release(item)

    def stats(self):
        return {"created": self._created, "in_use": len(self._out), "idle": len(self._idle)}''',
    explanation=r'''Three rules make a pool safe. **Leased items are tracked by identity** (`id(item)`), so releasing a copy that merely compares equal is rejected, and a second `release` of the same object is rejected because the first one removed it from the leased table. **Items come back last-in first-out**, which keeps recently used (and likely still warm) items in play. And a **reset that fails discards the item**: putting a half-cleaned object back would hand the next borrower someone else's state, so it is dropped and the slot is free to be created again.

`lease()` is a `try/finally` around the `yield`, so the item goes back even when the caller's block raises; the exception is not swallowed.''',
    hints=[
        r'''Keep two things: a list of idle items (use `pop()` for last-in first-out) and a dict of acquired items keyed by `id(item)`.''',
        r'''`@contextmanager` plus `try: yield item finally: release` gives you the lease.''',
        r'''On a failing `reset`, lower the created count and re-raise: the item is not put back.''',
    ],
),
P(
    slug='pool-buffer-size-classes', title='Object Pool: A Buffer Pool With Size Classes', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Hand out zeroed bytearrays rounded up to a power of two, reuse them from per-size idle lists, and keep only a few idle per size.',
    related=[
        {'slug': 'lld-object-pool', 'why': 'The one-size version of the same pool.'},
        {'slug': 'lld-timeout-connection-pool', 'why': 'A pool that waits for a free item.'},
    ],
    statement=r'''Write `BufferPool(max_idle=2)`, a pool of `bytearray` buffers in **size classes**.

- `acquire(n)`: `n` must be an `int` from 1 to `1 << 20` (not `bool`), else `ValueError`. The buffer has length equal to the smallest power of two that is **at least `n` and at least 16**: `acquire(1)` and `acquire(16)` give 16, `acquire(17)` gives 32, `acquire(100)` gives 128.
- If an idle buffer of that class exists, reuse it (a **hit**); otherwise make a new one (a **miss**). Every buffer returned by `acquire` is all zero bytes.
- `release(buf)`: `buf` must be a buffer that was handed out and is **still out** (by identity), else `ValueError`. Its contents are **zeroed** and, if that class has fewer than `max_idle` idle buffers, it becomes idle; otherwise it is **dropped** (counted, not kept).
- `stats()` returns `{"hits": h, "misses": m, "idle": total idle buffers, "dropped": d}`.

**Example**

```python
pool = BufferPool()
b = pool.acquire(100)      # len(b) == 128
pool.release(b)
pool.acquire(70) is b      # True: same class, reused
```''',
    starter=r'''class BufferPool:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

pool = BufferPool()
assert pool.stats() == {"hits": 0, "misses": 0, "idle": 0, "dropped": 0}
for n, size in ((1, 16), (15, 16), (16, 16), (17, 32), (32, 32), (33, 64), (100, 128), (128, 128), (129, 256), (1 << 20, 1 << 20), ((1 << 19) + 1, 1 << 20)):
    buf = pool.acquire(n)
    assert type(buf) is bytearray and len(buf) == size and not any(buf), (n, size)
assert pool.stats()["misses"] == 11 and pool.stats()["hits"] == 0
pool = BufferPool()
b = pool.acquire(100)
b[0] = 255
b[127] = 7
pool.release(b)
assert pool.stats() == {"hits": 0, "misses": 1, "idle": 1, "dropped": 0}
assert not any(b)
c = pool.acquire(70)
assert c is b and len(c) == 128 and not any(c) and pool.stats() == {"hits": 1, "misses": 1, "idle": 0, "dropped": 0}
d = pool.acquire(20)
assert d is not c and len(d) == 32 and pool.stats()["misses"] == 2
pool.release(c)
e = pool.acquire(16)
assert e is not c and len(e) == 16 and pool.stats()["idle"] == 1
assert raises(ValueError, pool.release, c) and raises(ValueError, pool.release, bytearray(128)) and raises(ValueError, pool.release, e.copy())
assert raises(ValueError, pool.release, None) and raises(ValueError, pool.release, bytes(16))
pool = BufferPool(max_idle=2)
bufs = [pool.acquire(10) for _ in range(3)]
for buf in bufs:
    buf[0] = 1
    pool.release(buf)
assert pool.stats() == {"hits": 0, "misses": 3, "idle": 2, "dropped": 1}
assert pool.acquire(5) is bufs[1] and pool.acquire(5) is bufs[0]
assert pool.stats()["hits"] == 2 and pool.stats()["idle"] == 0
big = pool.acquire(1000)
small = pool.acquire(10)
pool.release(big)
pool.release(small)
assert pool.stats()["idle"] == 2 and pool.stats()["dropped"] == 1
assert pool.acquire(600) is big and pool.acquire(16) is small
zero = BufferPool(max_idle=0)
z = zero.acquire(16)
zero.release(z)
assert zero.stats() == {"hits": 0, "misses": 1, "idle": 0, "dropped": 1}
assert zero.acquire(16) is not z
for bad in (0, -5, (1 << 20) + 1, 2.0, "8", None, True):
    assert raises(ValueError, pool.acquire, bad), bad
assert pool.stats()["misses"] == 5 and raises(ValueError, BufferPool, -1)''',
    solution=r'''class BufferPool:
    def __init__(self, max_idle=2):
        if type(max_idle) is not int or max_idle < 0:
            raise ValueError("max_idle must be an int of at least 0")
        self._max_idle = max_idle
        self._idle = {}
        self._out = {}
        self._hits = 0
        self._misses = 0
        self._dropped = 0

    def acquire(self, n):
        if type(n) is not int or not 1 <= n <= 1 << 20:
            raise ValueError("n must be an int from 1 to 1048576")
        size = 16
        while size < n:
            size *= 2
        shelf = self._idle.setdefault(size, [])
        if shelf:
            buf = shelf.pop()
            self._hits += 1
        else:
            buf = bytearray(size)
            self._misses += 1
        self._out[id(buf)] = buf
        return buf

    def release(self, buf):
        if type(buf) is not bytearray or self._out.get(id(buf)) is not buf:
            raise ValueError("not a buffer that is out")
        del self._out[id(buf)]
        buf[:] = bytes(len(buf))
        shelf = self._idle.setdefault(len(buf), [])
        if len(shelf) < self._max_idle:
            shelf.append(buf)
        else:
            self._dropped += 1

    def stats(self):
        idle = sum(len(shelf) for shelf in self._idle.values())
        return {"hits": self._hits, "misses": self._misses, "idle": idle, "dropped": self._dropped}''',
    explanation=r'''Rounding every request up to a power of two is what makes reuse possible: a buffer for 100 bytes is the same 128-byte buffer that later serves a request for 70. Without classes, almost no two requests would match and the pool would never hit.

Zeroing on **release** (not on acquire) means a buffer sitting in the pool never holds the previous caller's bytes, and capping the idle list per class stops one burst of traffic from pinning memory forever: the extra buffers are dropped and left to the garbage collector. Tracking the buffers that are out by `id` is what rejects a double release and a foreign `bytearray` of the right size.''',
    hints=[
        r'''Start at 16 and double until the size is at least `n`.''',
        r'''Keep a dict from size to a list of idle buffers, and a dict of buffers that are out keyed by `id`.''',
        r'''Zero a buffer with `buf[:] = bytes(len(buf))` so it stays the same object.''',
    ],
),
P(
    slug='pool-audit-log', title='Object Pool: Audit an Acquire and Release Log', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Read a log of acquire and release events and report leaks, double acquires, double releases and the peak number of items out at once.',
    related=[
        {'slug': 'gateway-contract-check', 'why': 'Another checker that tests behaviour from the outside.'},
        {'slug': 'lld-object-pool', 'why': 'The pool whose log you are auditing.'},
    ],
    statement=r'''Write `audit(events)`, a checker for the log of a pool. `events` is a list of `(action, item_id)` pairs, where `action` is `"acquire"` or `"release"` and `item_id` is a non-empty `str`. Anything else (an unknown action, an item that is not a 2-tuple, a bad id) raises `ValueError`.

Walk the events in order, remembering which ids are **out**:

- `acquire` of an id that is already out: record it in `double_acquire` (the pool handed the same item to two people) and change nothing else.
- `acquire` of an id that is not out: it is now out.
- `release` of an id that is out: it is no longer out.
- `release` of an id that is not out: record it in `double_release` and change nothing else.

Return a dict with:

- `"leaked"`: the ids still out at the end, sorted.
- `"double_acquire"` and `"double_release"`: the offending ids **in the order they happened** (an id is listed once per offence).
- `"peak"`: the largest number of ids out at one time.
- `"ok"`: `True` only if all three lists are empty.

**Example**

```python
audit([("acquire", "a"), ("release", "a"), ("release", "a")])
# {'leaked': [], 'double_acquire': [], 'double_release': ['a'], 'peak': 1, 'ok': False}
```''',
    starter=r'''def audit(events):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert audit([]) == {"leaked": [], "double_acquire": [], "double_release": [], "peak": 0, "ok": True}
assert audit([("acquire", "a"), ("release", "a")]) == {"leaked": [], "double_acquire": [], "double_release": [], "peak": 1, "ok": True}
assert audit([("acquire", "a"), ("release", "a"), ("release", "a")]) == {"leaked": [], "double_acquire": [], "double_release": ["a"], "peak": 1, "ok": False}
assert audit([("acquire", "a"), ("acquire", "a")]) == {"leaked": ["a"], "double_acquire": ["a"], "double_release": [], "peak": 1, "ok": False}
assert audit([("release", "z")]) == {"leaked": [], "double_acquire": [], "double_release": ["z"], "peak": 0, "ok": False}
r = audit([("acquire", "b"), ("acquire", "a"), ("acquire", "c")])
assert r["leaked"] == ["a", "b", "c"] and r["peak"] == 3 and r["ok"] is False
r = audit([("acquire", "a"), ("acquire", "b"), ("release", "a"), ("acquire", "c"), ("release", "b"), ("release", "c"), ("acquire", "d"), ("release", "d")])
assert r == {"leaked": [], "double_acquire": [], "double_release": [], "peak": 2, "ok": True}
r = audit([("acquire", "a"), ("acquire", "a"), ("release", "a"), ("release", "a")])
assert r["double_acquire"] == ["a"] and r["double_release"] == ["a"] and r["leaked"] == [] and r["peak"] == 1
r = audit([("release", "x"), ("acquire", "y"), ("acquire", "y"), ("release", "x"), ("acquire", "y")])
assert r["double_release"] == ["x", "x"] and r["double_acquire"] == ["y", "y"] and r["leaked"] == ["y"] and r["peak"] == 1
r = audit([("acquire", "a"), ("acquire", "b"), ("acquire", "a"), ("release", "a"), ("release", "b")])
assert r["peak"] == 2 and r["double_acquire"] == ["a"] and r["leaked"] == []
r = audit([("acquire", "1"), ("acquire", "2"), ("release", "1"), ("release", "2"), ("acquire", "3"), ("acquire", "4"), ("acquire", "5")])
assert r["peak"] == 3 and r["leaked"] == ["3", "4", "5"]
log = [("acquire", "a"), ("release", "a")]
audit(log)
assert log == [("acquire", "a"), ("release", "a")]
assert audit(iter([("acquire", "q")]))["leaked"] == ["q"]
for bad in ([("grab", "a")], [("Acquire", "a")], [("acquire", "")], [("acquire", 5)], [("acquire", None)], [("acquire",)], [("acquire", "a", 1)], ["acquire"], [None], [["acquire", "a"]]):
    assert raises(ValueError, audit, bad), bad''',
    solution=r'''def audit(events):
    out = set()
    double_acquire = []
    double_release = []
    peak = 0
    for event in events:
        if type(event) is not tuple or len(event) != 2:
            raise ValueError("an event is an (action, id) pair")
        action, item = event
        if action not in ("acquire", "release"):
            raise ValueError("unknown action: " + repr(action))
        if type(item) is not str or not item:
            raise ValueError("an id is a non-empty string")
        if action == "acquire":
            if item in out:
                double_acquire.append(item)
            else:
                out.add(item)
                peak = max(peak, len(out))
        elif item in out:
            out.remove(item)
        else:
            double_release.append(item)
    return {
        "leaked": sorted(out),
        "double_acquire": double_acquire,
        "double_release": double_release,
        "peak": peak,
        "ok": not (out or double_acquire or double_release),
    }''',
    explanation=r'''A pool bug is rarely visible in one call: a leak shows only at the end, a double release only if you remember what was out. A log checker keeps exactly that memory, a set of ids that are out, and turns each rule into one branch.

Note what a violation does **not** change: a double acquire leaves the id out once (so a single release after it frees it), and a stray release does not push the count below zero. That keeps the later events judged on the real state, and `peak` measures the most items that were genuinely out together.''',
    hints=[
        r'''Keep a set of ids that are out; the peak is the largest its size reaches.''',
        r'''A rule-breaking event is only recorded; it must not change the set.''',
        r'''Validate each event before using it: a tuple of two, a known action, a non-empty `str` id.''',
    ],
),
]
