# LLD 27.13 (Memory, Garbage Collection and Performance): a cache that does not keep objects alive, a reference-count simulator that shows why cycles need the collector, and a bounded memoize that fixes a leak.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-13-memory-gc-performance.py
LECTURE = 'lld/27-python-interview/13-memory-garbage-collection-and-performance/README.md'

PROBLEMS = [
P(
    slug='mem-weak-cache', title='Memory: A Cache That Does Not Keep Objects Alive', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Share one object per key while someone uses it, and let it go when nobody does, with weak references instead of a dict that holds everything forever.',
    related=[
        {'slug': 'lld-lru-cache', 'why': 'A cache that bounds memory by evicting, instead of by weak references.'},
        {'slug': 'count-distinct-objects', 'why': 'What is one object and what is many.'},
    ],
    statement=r'''Write `WeakCache`: it hands out the **same object** for the same key while some other part of the program still holds that object, and forgets it once nobody does. It must **not** keep objects alive by itself.

- `get_or_create(key, factory)`: if a live object is cached under `key`, return it (a **hit**). Otherwise call `factory(key)` (a **miss**), remember the result **weakly** and return it. A key must be hashable (an unhashable key raises `TypeError`).
- If `factory` raises, the error propagates and nothing is cached. If the result cannot be weakly referenced (for example an `int` or a `tuple`), raise `TypeError` and cache nothing.
- `hits` and `misses` count the two cases. A miss is counted when `factory` is called, even if it then fails.
- `len(cache)` is the number of entries whose object is still alive, and `key in cache` is `True` only for a live entry. Entries whose object has been freed must not be counted (the tests call `gc.collect()` after dropping the last reference).
- `keys()` returns the live keys as a list, in the order they were first created.

**Example**

```python
cache = WeakCache()
a = cache.get_or_create("k", Blob)
cache.get_or_create("k", Blob) is a     # True: a hit
del a
len(cache)                              # 0: nothing holds it any more
```''',
    starter=r'''class WeakCache:
    ...''',
    tests=r'''import gc

def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Blob:
    def __init__(self, key):
        self.key = key
cache = WeakCache()
assert len(cache) == 0 and cache.hits == 0 and cache.misses == 0 and cache.keys() == []
a = cache.get_or_create("a", Blob)
assert isinstance(a, Blob) and a.key == "a" and cache.misses == 1 and cache.hits == 0
assert cache.get_or_create("a", Blob) is a and cache.hits == 1 and cache.misses == 1
b = cache.get_or_create("b", Blob)
assert b is not a and len(cache) == 2 and "a" in cache and "b" in cache and "c" not in cache
assert cache.keys() == ["a", "b"]
calls = []
def counting(key):
    calls.append(key)
    return Blob(key)
assert cache.get_or_create("a", counting) is a and calls == []
del a
gc.collect()
assert len(cache) == 1 and "a" not in cache and cache.keys() == ["b"]
again = cache.get_or_create("a", counting)
assert calls == ["a"] and again.key == "a" and len(cache) == 2 and cache.keys() == ["b", "a"]
del again, b
gc.collect()
assert len(cache) == 0 and cache.keys() == []
class Node:
    def __init__(self, key):
        self.key = key
        self.me = self
cycle = cache.get_or_create("cycle", Node)
assert "cycle" in cache
del cycle
gc.collect()
assert "cycle" not in cache and len(cache) == 0
cache = WeakCache()
def boom(key):
    raise ValueError("no object for " + key)
assert raises(ValueError, cache.get_or_create, "x", boom)
assert len(cache) == 0 and "x" not in cache and cache.misses == 1 and cache.hits == 0
for plain in (5, "text", (1, 2), None):
    assert raises(TypeError, cache.get_or_create, "p", lambda key, plain=plain: plain), plain
assert len(cache) == 0 and "p" not in cache
assert raises(TypeError, cache.get_or_create, ["unhashable"], Blob)
keep = cache.get_or_create("k", Blob)
other = WeakCache()
assert "k" not in other and other.get_or_create("k", Blob) is not keep
class Slotted:
    __slots__ = ("key",)
    def __init__(self, key):
        self.key = key
assert raises(TypeError, cache.get_or_create, "s", Slotted)
class WeakSlotted:
    __slots__ = ("key", "__weakref__")
    def __init__(self, key):
        self.key = key
ws = cache.get_or_create("ws", WeakSlotted)
assert ws.key == "ws" and cache.get_or_create("ws", WeakSlotted) is ws''',
    solution=r'''import weakref


class WeakCache:
    def __init__(self):
        self._refs = {}
        self.hits = 0
        self.misses = 0

    def _live(self, key):
        ref = self._refs.get(key)
        obj = ref() if ref is not None else None
        if obj is None:
            self._refs.pop(key, None)
        return obj

    def get_or_create(self, key, factory):
        obj = self._live(key)
        if obj is not None:
            self.hits += 1
            return obj
        self.misses += 1
        obj = factory(key)
        self._refs[key] = weakref.ref(obj)
        return obj

    def __contains__(self, key):
        return self._live(key) is not None

    def keys(self):
        return [key for key in list(self._refs) if self._live(key) is not None]

    def __len__(self):
        return len(self.keys())''',
    explanation=r'''A normal dict holds a strong reference, so the cache itself keeps every object alive: a leak that looks like a feature. `weakref.ref(obj)` does not add to the reference count, so when the last real owner lets go, CPython frees the object and the reference then answers `None`. The cache checks the reference every time it is read and drops dead entries. Objects that are in a cycle (the `Node` in the test) are only freed by the cycle collector, which is why the test calls `gc.collect()`. Objects with `__slots__` need a `__weakref__` slot to be referenced weakly.''',
    hints=[
        r'''Store `weakref.ref(obj)` in the dict, not the object.''',
        r'''To read an entry, call the reference: it returns the object or `None`.''',
        r'''Compute `len` and `keys` from the live entries only; drop the dead ones as you meet them.''',
    ],
),
P(
    slug='mem-refcount-simulator', title='Memory: Reference Counts and Why Cycles Leak', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Simulate CPython freeing objects when their reference count reaches zero, and find which unreachable objects only the cycle collector can reclaim.',
    related=[
        {'slug': 'count-distinct-objects', 'why': 'Identity and references of Python objects.'},
        {'slug': 'lifetime-container', 'why': 'Who owns an object and for how long.'},
    ],
    statement=r'''Write `simulate_refcounts(refs, roots)`.

`refs` maps an object name to the **list** of names it references (names may repeat, and an object may reference itself). `roots` is a list of names held by the running program (for example local variables); a name that appears twice in `roots` is held twice. Every name in `refs` or `roots` must be a key of `refs`, and `refs` values must be lists, otherwise `ValueError`.

The reference count of an object is the number of times it appears in `roots` plus the number of times it appears in the lists of **all** objects (itself included).

Simulate reference counting:

1. The first objects to free are those whose count is 0, in sorted order of their names.
2. Freeing an object removes its outgoing references: for each target, in the listed order, decrease its count by 1. A target whose count reaches 0 is **appended** to the queue of objects to free. Objects are freed first in, first out.

Return a dict with three lists:

- `"freed"`: the objects freed by counting alone, in the order they were freed;
- `"leaked"`: the objects that were **not** freed and are **not reachable** from any root (they can only be reclaimed by the cycle collector), sorted by name;
- `"alive"`: the objects reachable from the roots, sorted by name.

**Example**

```python
refs = {"a": ["b"], "b": ["a"], "c": ["d"], "d": []}
simulate_refcounts(refs, [])
# {'freed': ['c', 'd'], 'leaked': ['a', 'b'], 'alive': []}
```''',
    starter=r'''def simulate_refcounts(refs, roots):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert simulate_refcounts({}, []) == {"freed": [], "leaked": [], "alive": []}
assert simulate_refcounts({"a": ["b"], "b": ["a"], "c": ["d"], "d": []}, []) == {"freed": ["c", "d"], "leaked": ["a", "b"], "alive": []}
assert simulate_refcounts({"a": ["b"], "b": ["c"], "c": []}, ["a"]) == {"freed": [], "leaked": [], "alive": ["a", "b", "c"]}
assert simulate_refcounts({"a": ["b"], "b": ["c"], "c": []}, []) == {"freed": ["a", "b", "c"], "leaked": [], "alive": []}
assert simulate_refcounts({"x": ["x"]}, []) == {"freed": [], "leaked": ["x"], "alive": []}
assert simulate_refcounts({"x": ["x"]}, ["x"]) == {"freed": [], "leaked": [], "alive": ["x"]}
cycle = {"a": ["b"], "b": ["a"]}
assert simulate_refcounts(cycle, ["a"]) == {"freed": [], "leaked": [], "alive": ["a", "b"]}
tail = {"a": ["b"], "b": ["a", "t"], "t": []}
assert simulate_refcounts(tail, []) == {"freed": [], "leaked": ["a", "b", "t"], "alive": []}
assert simulate_refcounts(tail, ["t"]) == {"freed": [], "leaked": ["a", "b"], "alive": ["t"]}
shared = {"p": ["s"], "q": ["s"], "s": []}
assert simulate_refcounts(shared, ["p"]) == {"freed": ["q"], "leaked": [], "alive": ["p", "s"]}
assert simulate_refcounts(shared, []) == {"freed": ["p", "q", "s"], "leaked": [], "alive": []}
twice = {"a": ["b", "b"], "b": []}
assert simulate_refcounts(twice, []) == {"freed": ["a", "b"], "leaked": [], "alive": []}
assert simulate_refcounts(twice, ["a"]) == {"freed": [], "leaked": [], "alive": ["a", "b"]}
assert simulate_refcounts({"a": [], "b": []}, ["b", "b"]) == {"freed": ["a"], "leaked": [], "alive": ["b"]}
order = {"z": ["m", "k"], "y": ["k"], "m": [], "k": []}
assert simulate_refcounts(order, []) == {"freed": ["y", "z", "m", "k"], "leaked": [], "alive": []}
fifo = {"a": ["c"], "b": ["d"], "c": ["e"], "d": [], "e": []}
assert simulate_refcounts(fifo, []) == {"freed": ["a", "b", "c", "d", "e"], "leaked": [], "alive": []}
mixed = {"r": ["a"], "a": ["b"], "b": ["a"], "g": ["h"], "h": ["g", "r"], "junk": []}
assert simulate_refcounts(mixed, ["r"]) == {"freed": ["junk"], "leaked": ["g", "h"], "alive": ["a", "b", "r"]}
dup = {"p": ["s", "s"], "q": ["s"], "s": []}
assert simulate_refcounts(dup, ["q"]) == {"freed": ["p"], "leaked": [], "alive": ["q", "s"]}
chain = {"n%d" % i: ["n%d" % (i + 1)] for i in range(8)}
chain["n8"] = []
assert simulate_refcounts(chain, ["n0"])["alive"] == ["n%d" % i for i in range(9)]
before = {"a": ["b"], "b": []}
simulate_refcounts(before, ["a"])
assert before == {"a": ["b"], "b": []}
assert raises(ValueError, simulate_refcounts, {"a": ["nope"]}, [])
assert raises(ValueError, simulate_refcounts, {"a": []}, ["nope"])
assert raises(ValueError, simulate_refcounts, {"a": "b", "b": []}, [])
assert raises(ValueError, simulate_refcounts, {"a": ("b",), "b": []}, [])''',
    solution=r'''from collections import deque


def simulate_refcounts(refs, roots):
    for name, targets in refs.items():
        if type(targets) is not list or any(t not in refs for t in targets):
            raise ValueError("bad reference list for " + str(name))
    if any(r not in refs for r in roots):
        raise ValueError("unknown root")
    count = {name: 0 for name in refs}
    for name in roots:
        count[name] += 1
    for targets in refs.values():
        for t in targets:
            count[t] += 1
    queue = deque(sorted(name for name in refs if count[name] == 0))
    freed = []
    while queue:
        name = queue.popleft()
        freed.append(name)
        for t in refs[name]:
            count[t] -= 1
            if count[t] == 0:
                queue.append(t)
    reachable = set()
    stack = list(roots)
    while stack:
        name = stack.pop()
        if name not in reachable:
            reachable.add(name)
            stack.extend(refs[name])
    leaked = sorted(set(refs) - set(freed) - reachable)
    return {"freed": freed, "leaked": leaked, "alive": sorted(reachable)}''',
    explanation=r'''This is CPython's first line of defence: every object counts the references to it and is freed the moment the count is 0, which in turn lowers the counts of what it pointed to. A chain unwinds completely. A cycle never gets to 0, because its members keep each other counted, so they stay in memory even though no root can reach them: that group is exactly what the separate cycle collector (`gc`) finds by looking at reachability. Objects hanging off a cycle are stuck with it, as the `tail` example shows.''',
    hints=[
        r'''First count: roots plus every appearance in any list, self references included.''',
        r'''Use a queue for the objects at zero; freeing one lowers the counts of its targets in listed order.''',
        r'''Leaked = not freed and not reachable from the roots (walk the graph from the roots).''',
    ],
),
P(
    slug='mem-bounded-memoize', title='Memory: Memoize Without a Leak', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a memoize decorator whose cache has a size limit and drops the least recently used result, so caching a slow function cannot grow without bound.',
    related=[
        {'slug': 'lld-lru-cache', 'why': 'The same eviction rule as a class.'},
        {'slug': 'weighted-lru-cache', 'why': 'Bounding a cache by weight instead of count.'},
    ],
    statement=r'''Write `memoize(maxsize)`, a decorator factory.

- `maxsize` must be an `int` of at least 1 (a `bool` is not accepted), otherwise `ValueError`.
- The decorated function returns the cached result when it is called again with the **same arguments**. The key is the positional arguments plus the keyword arguments **in any order** (`f(a=1, b=2)` and `f(b=2, a=1)` share an entry). `f(1)` and `f(a=1)` are different keys. An unhashable argument raises `TypeError` (and does not change the cache).
- At most `maxsize` results are kept. When a new result would exceed it, drop the **least recently used** one. A cache hit counts as a use. A result of `None` is a valid cached value.
- If the function raises, the error propagates and nothing is cached.
- The wrapper keeps the `__name__` of the function and has `cache_info()` returning a dict `{"hits": h, "misses": m, "size": s, "maxsize": maxsize}` and `cache_clear()` which empties the cache and resets the counters. A call that raises counts as a miss.

**Example**

```python
@memoize(2)
def square(n): return n * n
square(1); square(2); square(1); square(3)   # 2 was the least recently used, so it is dropped
```''',
    starter=r'''def memoize(maxsize):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

calls = []
@memoize(2)
def square(n):
    """Square it."""
    calls.append(n)
    return n * n
assert square.__name__ == "square" and square.__doc__ == "Square it."
assert square.cache_info() == {"hits": 0, "misses": 0, "size": 0, "maxsize": 2}
assert square(3) == 9 and square(3) == 9 and calls == [3]
assert square.cache_info() == {"hits": 1, "misses": 1, "size": 1, "maxsize": 2}
assert square(4) == 16 and square(5) == 25 and calls == [3, 4, 5]
assert square.cache_info()["size"] == 2
assert square(3) == 9 and calls == [3, 4, 5, 3]
calls.clear()
square.cache_clear()
assert square.cache_info() == {"hits": 0, "misses": 0, "size": 0, "maxsize": 2}
square(1)
square(2)
square(1)
square(3)
assert calls == [1, 2, 3]
square(1)
assert calls == [1, 2, 3]
square(2)
assert calls == [1, 2, 3, 2]
calls.clear()
square.cache_clear()
square(1)
square(2)
square(2)
square(3)
square(1)
assert calls == [1, 2, 3, 1]
log = []
@memoize(3)
def add(a, b=0, *, c=0):
    log.append((a, b, c))
    return a + b + c
assert add(1, 2, c=3) == 6 and add(1, 2, c=3) == 6 and log == [(1, 2, 3)]
assert add(1, b=2, c=3) == 6 and len(log) == 2
assert add(1, c=3, b=2) == 6 and len(log) == 2
assert add(a=1) == 1 and add(1) == 1 and len(log) == 4
@memoize(2)
def nothing():
    log.append("nothing")
assert nothing() is None and nothing() is None and log.count("nothing") == 1
info = nothing.cache_info()
assert info["hits"] == 1 and info["misses"] == 1 and info["size"] == 1
state = {"fail": True}
@memoize(2)
def flaky(n):
    if state["fail"]:
        raise ValueError("not yet")
    return n * 2
assert raises(ValueError, flaky, 1)
assert flaky.cache_info() == {"hits": 0, "misses": 1, "size": 0, "maxsize": 2}
state["fail"] = False
assert flaky(1) == 2 and flaky.cache_info()["size"] == 1
@memoize(2)
def ident(x):
    return x
assert raises(TypeError, ident, [1])
assert raises(TypeError, lambda: ident(x={"a": 1}))
assert ident.cache_info()["size"] == 0
@memoize(1)
def one(n):
    return n
one(1)
one(2)
assert one.cache_info()["size"] == 1
other = memoize(2)(lambda n: n)
assert other(1) == 1 and other.cache_info()["misses"] == 1
for bad in (0, -3, 1.5, "2", None, True):
    assert raises(ValueError, memoize, bad), bad''',
    solution=r'''import functools
from collections import OrderedDict


def memoize(maxsize):
    if type(maxsize) is not int or maxsize < 1:
        raise ValueError("maxsize must be an int of at least 1")

    def decorator(fn):
        cache = OrderedDict()
        stats = {"hits": 0, "misses": 0}

        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            key = (args, tuple(sorted(kwargs.items())))
            hash(key)
            if key in cache:
                cache.move_to_end(key)
                stats["hits"] += 1
                return cache[key]
            stats["misses"] += 1
            result = fn(*args, **kwargs)
            cache[key] = result
            if len(cache) > maxsize:
                cache.popitem(last=False)
            return result

        def cache_info():
            return {"hits": stats["hits"], "misses": stats["misses"], "size": len(cache), "maxsize": maxsize}

        def cache_clear():
            cache.clear()
            stats["hits"] = 0
            stats["misses"] = 0

        wrapper.cache_info = cache_info
        wrapper.cache_clear = cache_clear
        return wrapper
    return decorator''',
    explanation=r'''An unbounded cache is the classic Python "leak": nothing is lost, every result is still referenced, so it grows forever. Bounding it with least-recently-used eviction trades a recomputation for a ceiling on memory. `OrderedDict` makes that cheap: `move_to_end` on a hit, `popitem(last=False)` to drop the oldest. Sorting the keyword items makes the key independent of argument order, and calling `hash(key)` up front rejects unhashable arguments before the function runs or the counters move.''',
    hints=[
        r'''Use an `OrderedDict`: `move_to_end(key)` on a hit and `popitem(last=False)` to evict.''',
        r'''Build the key as `(args, tuple(sorted(kwargs.items())))`.''',
        r'''Check `key in cache` instead of testing the value, so a cached `None` still counts as a hit.''',
    ],
),
]
