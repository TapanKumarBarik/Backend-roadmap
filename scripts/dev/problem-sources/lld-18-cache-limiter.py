# LLD 18 (LRU/LFU cache and rate limiter): three problems that the existing LRU, LFU, TTL, token-bucket and sliding-window problems do not cover. A weight-bounded LRU; the sliding-window counter; per-key token buckets with retry-after and idle cleanup.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-18-cache-limiter.py
L = 'lld/18-lru-lfu-cache-and-rate-limiter/README.md'

PROBLEMS = [
P(
    slug='weighted-lru-cache', title='LRU Cache Bounded by Total Weight', topic='python-fundamentals', difficulty='advanced', module=L,
    description='An LRU cache whose capacity is a total weight (bytes) instead of a count: one insert can evict several old entries, and one that is too heavy changes nothing.',
    related=[
        {'slug': 'lld-lru-cache', 'why': 'The count-bounded LRU this builds on.'},
        {'slug': 'lld-lfu-cache', 'why': 'Frequency instead of recency as the eviction rule.'},
    ],
    statement=r'''Real caches are bounded by **size**, not by item count. Write a class `WeightedLRU`:

`WeightedLRU(capacity)`: `capacity` is a whole number `>= 1` (`bool` is not a number), the maximum total weight.

- `put(key, value, weight)`: `key` is a non-empty string, `weight` a whole number `>= 1`. The entry becomes the **most recently used**; putting an existing key **replaces** its value and weight. Then, while the total weight is **above** the capacity, evict the **least recently used** entry. Returns the list of evicted keys, oldest first (`[]` if none). A total equal to the capacity fits.
  - A `weight` larger than the capacity raises `ValueError("too heavy")` and changes **nothing** (an existing entry with that key stays as it was).
- `get(key, default=None)`: returns the value and marks the entry most recently used; a missing key returns `default` (a stored `None` is a hit).
- `delete(key)`: removes the entry; `True` if it existed, else `False`.
- `keys()`: the keys from least to most recently used (a new list).
- `used`: a property, the current total weight; `len(cache)` is the number of entries.

`ValueError` for bad arguments, raised before anything changes.

**Example**

```python
c = WeightedLRU(10)
c.put("a", "A", 4); c.put("b", "B", 4)
c.put("c", "C", 4)     # ['a']      total 12 > 10: evict the oldest
c.put("d", "D", 9)     # ['b', 'c'] total 13 then 9
```''',
    starter=r'''class WeightedLRU:
    def __init__(self, capacity):
        ...

    def put(self, key, value, weight):
        ...

    def get(self, key, default=None):
        ...

    def delete(self, key):
        ...

    def keys(self):
        ...

    @property
    def used(self):
        ...

    def __len__(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def part1():
    c = WeightedLRU(10)
    assert c.put("a", "A", 4) == [] and c.put("b", "B", 4) == []
    assert c.used == 8 and len(c) == 2 and c.keys() == ["a", "b"]
    assert c.get("a") == "A" and c.keys() == ["b", "a"]
    assert c.put("c", "C", 4) == ["b"]
    assert c.keys() == ["a", "c"] and c.used == 8
    assert c.put("d", "D", 9) == ["a", "c"]
    assert c.keys() == ["d"] and c.used == 9 and len(c) == 1
    assert c.put("d", "D2", 3) == []
    assert c.used == 3 and c.get("d") == "D2"
    assert c.put("e", "E", 7) == []
    assert c.used == 10 and c.keys() == ["d", "e"]
    assert c.put("f", "F", 1) == ["d"]
    assert c.keys() == ["e", "f"] and c.used == 8
    assert c.put("e", "E2", 10) == ["f"]
    assert c.keys() == ["e"] and c.used == 10 and c.get("e") == "E2"
    return True

def part2():
    c = WeightedLRU(10)
    c.put("e", "E", 10)
    assert raises(ValueError, c.put, "z", "Z", 11)
    assert c.keys() == ["e"] and c.used == 10 and c.get("z") is None
    assert raises(ValueError, c.put, "e", "other", 11)
    assert c.get("e") == "E" and c.used == 10
    assert c.delete("e") is True and c.delete("e") is False
    assert c.used == 0 and len(c) == 0 and c.keys() == []
    assert c.get("nope") is None and c.get("nope", 5) == 5
    c.put("n", None, 1)
    assert c.get("n", "miss") is None
    c2 = WeightedLRU(5)
    c2.put("a", 1, 2)
    c2.put("b", 2, 2)
    assert c2.delete("a") is True and c2.used == 2
    assert c2.put("c", 3, 3) == [] and c2.keys() == ["b", "c"]
    ks = c2.keys()
    ks.append("zzz")
    assert c2.keys() == ["b", "c"]
    c3 = WeightedLRU(3)
    c3.put("a", 1, 1)
    c3.put("b", 2, 1)
    c3.put("c", 3, 1)
    c3.get("a")
    assert c3.put("d", 4, 1) == ["b"]
    assert c3.put("a", 9, 2) == ["c"]
    assert c3.keys() == ["d", "a"] and c3.used == 3
    return True

def part3():
    for bad in (0, -1, True, 1.5, "3", None):
        assert raises(ValueError, WeightedLRU, bad)
    c = WeightedLRU(5)
    for k in ("", None, 5, ("a",)):
        assert raises(ValueError, c.put, k, 1, 1)
    for w in (0, -1, True, 1.5, "2", None):
        assert raises(ValueError, c.put, "a", 1, w)
    assert len(c) == 0 and c.used == 0
    return True

assert part1()
assert part2()
assert part3()''',
    solution=r'''def _whole(x):
    return type(x) is int


class WeightedLRU:
    def __init__(self, capacity):
        if not _whole(capacity) or capacity < 1:
            raise ValueError("capacity must be a whole number >= 1")
        self._capacity = capacity
        self._items = {}          # key -> (value, weight); dict order = recency, oldest first
        self._used = 0

    def put(self, key, value, weight):
        if type(key) is not str or key == "":
            raise ValueError("key must be a non-empty string")
        if not _whole(weight) or weight < 1:
            raise ValueError("weight must be a whole number >= 1")
        if weight > self._capacity:
            raise ValueError("too heavy")
        if key in self._items:
            self._used -= self._items.pop(key)[1]
        self._items[key] = (value, weight)
        self._used += weight
        evicted = []
        while self._used > self._capacity:
            oldest = next(iter(self._items))
            self._used -= self._items.pop(oldest)[1]
            evicted.append(oldest)
        return evicted

    def get(self, key, default=None):
        if key not in self._items:
            return default
        entry = self._items.pop(key)
        self._items[key] = entry
        return entry[0]

    def delete(self, key):
        if key not in self._items:
            return False
        self._used -= self._items.pop(key)[1]
        return True

    def keys(self):
        return list(self._items)

    @property
    def used(self):
        return self._used

    def __len__(self):
        return len(self._items)''',
    explanation=r'''The structure is the same as the count-bounded LRU: an ordered map where the oldest entry is first, so a hit is `pop` and re-insert (move to the end) and eviction takes the first key, all O(1). What changes is the **eviction condition**: instead of "more than N items" it is "total weight above the capacity", so one large insert can evict several small entries in a loop.

Three details are the interview points. An entry that alone exceeds the capacity must be **rejected before** anything is evicted; otherwise the loop would empty the whole cache and then evict the new entry too. Replacing a key first removes its old weight, so a replacement is not double counted. And because the new entry is the most recent, the loop can never evict it once its own weight fits. `get` reorders, so in a real service it takes the same lock as `put`.''',
    hints=[
        r'''Keep a dict from key to `(value, weight)`: Python dicts remember insertion order, so the first key is the oldest. Move a key to the end by popping and re-inserting it.''',
        r'''Reject `weight > capacity` first. For a replacement, subtract the old weight before adding the new one, then evict the first key while `used > capacity`.''',
    ],
),
P(
    slug='sliding-window-counter-limiter', title='Sliding Window Counter: Two Numbers, No Boundary Burst', topic='python-fundamentals', difficulty='advanced', module=L,
    description='A rate limiter that weights the previous fixed window by how much of it still overlaps the sliding window, so a burst at a window boundary is not allowed twice.',
    related=[
        {'slug': 'lld-sliding-window-rate-limiter', 'why': 'The exact sliding-window log, which stores every timestamp.'},
        {'slug': 'token-bucket-rate-limiter', 'why': 'The burst-friendly alternative.'},
    ],
    statement=r'''A fixed window of 100 requests per minute lets a client send 100 at 0:59 and 100 more at 1:00. The **sliding window counter** fixes this with two numbers per key. Write a class `SlidingWindowCounter`:

`SlidingWindowCounter(limit, window)`: `limit` requests per `window` time units; both whole numbers `>= 1`.

`allow(now)` returns `True` or `False`. `now` is a whole number `>= 0`.

- Time is cut into fixed windows `[0, window)`, `[window, 2*window)`, ... Keep the count of the **current** window and of the **previous** one. When time moves into the next window, the old current count becomes the previous one; if more than one whole window was skipped, the previous count is `0`.
- Let `elapsed = now - start_of_current_window`. The **estimated** count is `previous * (window - elapsed) / window + current`.
- Allow the request when `estimate + 1 <= limit` (use integers: `previous * (window - elapsed) + current * window + window <= limit * window`). An allowed request increments `current`; a **denied request is not counted**.
- `now` must never go backwards: `ValueError("time went backwards")`. Bad arguments are a `ValueError` (`bool` is not a number).

**Example**

```python
rl = SlidingWindowCounter(4, 10)
[rl.allow(t) for t in (6, 7, 8, 9)]      # [True, True, True, True]
[rl.allow(t) for t in (10, 11, 12, 13)]  # [False, False, False, True]   no boundary burst
```''',
    starter=r'''class SlidingWindowCounter:
    def __init__(self, limit, window):
        ...

    def allow(self, now):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def run(rl, times):
    return [rl.allow(t) for t in times]

def part1():
    rl = SlidingWindowCounter(4, 10)
    assert run(rl, (0, 1, 2, 3)) == [True] * 4
    assert run(rl, (4, 9, 9)) == [False] * 3
    assert run(rl, (10,)) == [False]
    assert run(rl, (15, 15, 15)) == [True, True, False]
    assert run(rl, (20, 20, 20)) == [True, True, False]
    assert run(rl, (45, 45, 45, 45, 45)) == [True, True, True, True, False]
    rl = SlidingWindowCounter(4, 10)
    assert run(rl, (6, 7, 8, 9)) == [True] * 4
    assert run(rl, (10, 11, 12, 13)) == [False, False, False, True]
    return True

def part2():
    rl = SlidingWindowCounter(1, 10)
    assert run(rl, (0, 5, 9)) == [True, False, False]
    assert run(rl, (10, 19, 20)) == [False, False, True]
    rl = SlidingWindowCounter(3, 5)
    assert run(rl, (0, 0, 0, 0)) == [True, True, True, False]
    assert run(rl, (5, 6, 7, 8, 9, 10, 14, 14)) == [False, False, True, False, True, True, True, False]
    return True

def part3():
    rl = SlidingWindowCounter(2, 10)
    assert run(rl, (3, 3)) == [True, True]
    assert run(rl, (35, 35, 35)) == [True, True, False]
    assert raises(ValueError, rl.allow, 34)
    assert run(rl, (35,)) == [False]
    one = SlidingWindowCounter(5, 1)
    assert run(one, (0, 0, 0, 0, 0, 0)) == [True] * 5 + [False]
    assert run(one, (1,)) == [False]
    for bad in ((0, 5), (-1, 5), (True, 5), (1.5, 5), ("4", 5), (4, 0), (4, -3), (4, True), (4, 2.5), (4, None)):
        assert raises(ValueError, SlidingWindowCounter, *bad)
    for bad in (-1, True, 1.5, "3", None):
        assert raises(ValueError, SlidingWindowCounter(2, 10).allow, bad)
    return True

assert part1()
assert part2()
assert part3()''',
    solution=r'''def _whole(x):
    return type(x) is int


class SlidingWindowCounter:
    def __init__(self, limit, window):
        if not _whole(limit) or limit < 1 or not _whole(window) or window < 1:
            raise ValueError("limit and window must be whole numbers >= 1")
        self._limit, self._window = limit, window
        self._id = None
        self._current = 0
        self._previous = 0
        self._last = 0

    def allow(self, now):
        if not _whole(now) or now < 0:
            raise ValueError("now must be a whole number >= 0")
        if now < self._last:
            raise ValueError("time went backwards")
        self._last = now
        window_id = now // self._window
        if self._id is None:
            self._id = window_id
        elif window_id == self._id + 1:
            self._previous, self._current, self._id = self._current, 0, window_id
        elif window_id > self._id + 1:
            self._previous, self._current, self._id = 0, 0, window_id
        elapsed = now - self._id * self._window
        weighted = self._previous * (self._window - elapsed) + self._current * self._window
        if weighted + self._window <= self._limit * self._window:
            self._current += 1
            return True
        return False''',
    explanation=r'''The fixed-window counter forgets everything at the boundary, which is exactly when a client can double its rate. The sliding window counter keeps the **previous** window's count and treats it as spread evenly across that window, so at time `elapsed` into the current window only the fraction `(window - elapsed) / window` of it still "overlaps" the last `window` units. The estimate is therefore `previous * (window - elapsed) / window + current`, and the whole decision uses two integers per key: O(1) memory, unlike the log which stores every timestamp.

The test with limit 4 shows the point: four requests at `6..9` fill the window, and at `10` and `11` the previous window still counts almost fully, so they are denied; only at `13` has enough of it slid out. Two details matter: a **denied request is not counted** (otherwise a client hammering a full limiter would never recover), and skipping more than a whole window resets the previous count to zero. The cross-multiplied integer test avoids floating-point division entirely.''',
    hints=[
        r'''Keep `current`, `previous` and the id of the current window (`now // window`). Moving to the next window: `previous = current`, `current = 0`; skipping further: `previous = 0` too.''',
        r'''Compare `previous * (window - elapsed) + current * window + window` with `limit * window`: this is the estimate plus one request, scaled by `window` so everything stays an integer.''',
    ],
),
P(
    slug='keyed-bucket-retry-after', title='Per-Key Token Buckets with Retry-After and Cleanup', topic='python-fundamentals', difficulty='advanced', module=L,
    description='Token buckets per key in exact integer arithmetic that tell a rejected caller how long to wait, and drop idle keys so limiter memory cannot grow forever.',
    related=[
        {'slug': 'token-bucket-rate-limiter', 'why': 'The single-bucket version.'},
        {'slug': 'sliding-window-counter-limiter', 'why': 'The strict alternative with two counters.'},
    ],
    statement=r'''A good limiter answers "how long until I may retry?", keeps each user's bucket separate and does not leak memory for users who left. Write a class `KeyedLimiter`:

`KeyedLimiter(capacity, rate)`: a bucket holds up to `capacity` tokens and refills `rate` tokens per **second**; both whole numbers `>= 1`. A new key starts **full**.

All times are whole **milliseconds**. To stay exact, count in **milli-tokens** (1 token = 1000): a bucket gains `rate` milli-tokens per millisecond, up to `capacity * 1000`.

- `allow(key, now)` returns `(True, 0)` and takes one token, or `(False, retry_ms)` when fewer than one token is available, where `retry_ms` is the **smallest whole number of milliseconds** after which a request would succeed (round up). A denied request takes nothing. `key` is a non-empty string; `now` a whole number `>= 0` that must not go **backwards for that key** (`ValueError("time went backwards")`).
- `cleanup(now)` deletes every key whose bucket would be **full again** at `now` (it cannot be told apart from a brand-new key) and returns how many were deleted.
- `size`: a property, the number of keys currently stored.

`ValueError` for bad arguments (`bool` is not a number), before anything changes.

**Example**

```python
rl = KeyedLimiter(3, 2)                   # 3 tokens, 2 per second
[rl.allow("ann", 0) for _ in range(4)]    # three (True, 0), then (False, 500)
rl.allow("ann", 500)                      # (True, 0)
```''',
    starter=r'''class KeyedLimiter:
    def __init__(self, capacity, rate):
        ...

    def allow(self, key, now):
        ...

    def cleanup(self, now):
        ...

    @property
    def size(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def part1():
    rl = KeyedLimiter(3, 2)
    assert [rl.allow("ann", 0) for _ in range(3)] == [(True, 0)] * 3
    assert rl.allow("ann", 0) == (False, 500)
    assert rl.allow("ann", 250) == (False, 250)
    assert rl.allow("ann", 500) == (True, 0)
    assert rl.allow("ann", 500) == (False, 500)
    assert rl.allow("bob", 0) == (True, 0)
    assert rl.size == 2
    rl3 = KeyedLimiter(1, 3)
    assert rl3.allow("k", 0) == (True, 0)
    assert rl3.allow("k", 0) == (False, 334)
    assert rl3.allow("k", 333) == (False, 1)
    assert rl3.allow("k", 334) == (True, 0)
    return True

def part2():
    rl = KeyedLimiter(2, 1)
    assert rl.allow("a", 0) == (True, 0)
    assert rl.allow("a", 0) == (True, 0)
    assert rl.allow("a", 10) == (False, 990)
    assert rl.allow("a", 1000) == (True, 0)
    assert rl.allow("a", 1000) == (False, 1000)
    assert rl.allow("a", 100000) == (True, 0)
    assert rl.allow("a", 100000) == (True, 0)
    assert rl.allow("a", 100000) == (False, 1000)
    big = KeyedLimiter(5, 10)
    assert [big.allow("x", 0)[0] for _ in range(5)] == [True] * 5
    assert big.allow("x", 0) == (False, 100)
    assert big.allow("x", 99) == (False, 1)
    assert big.allow("x", 100) == (True, 0)
    assert big.allow("x", 150) == (False, 50)
    assert big.allow("x", 200) == (True, 0)
    return True

def part3():
    rl = KeyedLimiter(2, 1)
    rl.allow("a", 0)
    rl.allow("b", 0)
    rl.allow("b", 0)
    assert rl.size == 2
    assert rl.cleanup(999) == 0 and rl.size == 2
    assert rl.cleanup(1000) == 1 and rl.size == 1
    assert rl.allow("a", 5000) == (True, 0) and rl.allow("a", 5000) == (True, 0)
    assert rl.allow("a", 5000) == (False, 1000)
    assert rl.cleanup(1999) == 0
    assert rl.cleanup(2000) == 1 and rl.size == 1
    assert rl.cleanup(10 ** 6) == 1 and rl.size == 0
    assert rl.cleanup(10 ** 6) == 0
    rl.allow("z", 50)
    assert raises(ValueError, rl.allow, "z", 49)
    assert rl.allow("z", 50) == (True, 0)
    assert rl.allow("other", 10) == (True, 0)
    return True

def part4():
    for bad in ((0, 1), (1, 0), (-1, 1), (1, -1), (True, 1), (1, True), (1.5, 1), (1, 1.5), ("2", 1), (None, 1)):
        assert raises(ValueError, KeyedLimiter, *bad)
    rl = KeyedLimiter(2, 1)
    for key in ("", None, 5):
        assert raises(ValueError, rl.allow, key, 0)
    for now in (-1, True, 1.5, "0", None):
        assert raises(ValueError, rl.allow, "k", now)
        assert raises(ValueError, rl.cleanup, now)
    assert rl.size == 0
    return True

assert part1()
assert part2()
assert part3()
assert part4()''',
    solution=r'''def _whole(x):
    return type(x) is int


class KeyedLimiter:
    def __init__(self, capacity, rate):
        if not _whole(capacity) or capacity < 1 or not _whole(rate) or rate < 1:
            raise ValueError("capacity and rate must be whole numbers >= 1")
        self._full = capacity * 1000
        self._rate = rate
        self._buckets = {}     # key -> [milli_tokens, last_ms]

    def _refilled(self, milli, last, now):
        return min(self._full, milli + (now - last) * self._rate)

    def allow(self, key, now):
        if type(key) is not str or key == "" or not _whole(now) or now < 0:
            raise ValueError("bad key or time")
        bucket = self._buckets.get(key)
        if bucket is None:
            bucket = [self._full, now]
        elif now < bucket[1]:
            raise ValueError("time went backwards")
        milli = self._refilled(bucket[0], bucket[1], now)
        if milli >= 1000:
            self._buckets[key] = [milli - 1000, now]
            return True, 0
        self._buckets[key] = [milli, now]
        return False, -(-(1000 - milli) // self._rate)

    def cleanup(self, now):
        if not _whole(now) or now < 0:
            raise ValueError("now must be a whole number >= 0")
        idle = [k for k, (milli, last) in self._buckets.items()
                if self._refilled(milli, last, max(now, last)) >= self._full]
        for k in idle:
            del self._buckets[k]
        return len(idle)

    @property
    def size(self):
        return len(self._buckets)''',
    explanation=r'''Counting in **milli-tokens** keeps everything an integer: refill is `elapsed_ms * rate` and one request costs exactly `1000`, so there are no floats and no off-by-one from rounding. The retry hint is the ceiling of `missing / rate`, written `-(-missing // rate)`: it is the first whole millisecond at which the bucket reaches one token, so a client that waits exactly that long is **guaranteed** to be allowed (the tests check `retry - 1` fails and `retry` succeeds). A denied call takes nothing; because refill is linear in elapsed time, storing the refilled value or waiting and refilling later gives the same answers.

`cleanup` solves the memory problem from the lecture: a bucket that would be full again is indistinguishable from a key never seen, so deleting it changes no future answer, and the state is bounded by the number of *recently active* keys. A dropped-and-returned key starts full, which is exactly what it would have been. Time is checked per key because separate clients' clocks need not be globally ordered.''',
    hints=[
        r'''Store `[milli_tokens, last_ms]` per key. Refill is `min(capacity * 1000, milli + (now - last) * rate)`.''',
        r'''The wait for a missing `m` milli-tokens is `ceil(m / rate)` milliseconds; with integers that is `-(-m // rate)`.''',
        r'''In `cleanup`, compute what each bucket would hold at `now`; keys that are full again can be deleted.''',
    ],
),
]
