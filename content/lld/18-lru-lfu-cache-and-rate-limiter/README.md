# 18 · LRU / LFU Cache & Rate Limiter: O(1) Eviction, Token Bucket, Sliding Window

<!-- hero: lld -->
**Low-Level Design · Lecture 18 · 75 minutes** · Prerequisites: [08 · Behavioral Patterns I](../08-behavioral-patterns-i/README.md) (Strategy for the eviction policy), [10 · Concurrency-Safe Design](../10-concurrency-safe-design/README.md) and [11 · Requirements to Class Diagrams](../11-requirements-to-class-diagrams/README.md).

> [!sixty]
> 1. **A cache is a hash map plus an ordering structure** (a doubly linked list for LRU, frequency buckets for LFU), so lookup and eviction are both O(1).
> 2. **`get` is a write**: it reorders. Keep the two structures behind one lock and one method; a read-write lock does not help.
> 3. **LFU keeps `min_freq` incrementally**, never by scanning, and breaks ties by recency. The eviction policy is a Strategy.
> 4. **A rate limiter is a tiny per-key state machine** read-clock, refill, decide, update as one atomic step, with an **injected monotonic clock**. Token bucket allows bursts; fixed windows double-burst at the boundary; the sliding window counter is the cheap fix.
> 5. **Across servers the read-modify-write must be one atomic script** (Redis Lua): `GET` then `SET` is a race. Idle keys must expire or state grows forever.

## Roadmap

*"Implement an LRU cache with O(1) get and put."* Then *"Now LFU."* Then *"Make it thread-safe."* Then *"Design a rate limiter: 100 requests per minute per user."* Then *"Now across 10 servers."* That ladder is the interview, and each rung adds one idea. This lecture climbs it with runnable code.

After this lecture you will be able to:

- build an LRU with a map and ordered list, and explain why both
- keep LFU's `min_freq` incrementally and break ties by recency
- make the eviction policy a Strategy and bound a cache by weight
- implement a token bucket on an injected clock
- explain the fixed-window boundary burst and fix it with two counters
- make a limiter atomic across servers and bound its memory

> [!key] **If two structures must stay in sync, put them behind one lock and one method.**

<!-- play: cache-eviction-lab -->

> [!tip] **Try it:** see the four algorithms side by side in the [Rate Limiting simulator](/tools/rate-limiting/) and sketch `Cache → EvictionPolicy` in [LLD Studio](/tools/lld-studio/). PDF: [LRU/LFU Cache & Rate Limiter](/notes/lld-study-pack/lld-case-18-lru-lfu-cache-and-rate-limiter.pdf) or the [Complete Guide](/notes/lld-study-pack/lld-machine-coding-complete-guide.pdf).

## A puzzle: which key is evicted?

An LRU cache holds two entries. You `put a`, `put b`, `get a`, then `put c`. Which key is evicted, and why would a cache that ignores `get` for ordering pick the other one?

```python
from collections import OrderedDict

cache = OrderedDict()
capacity = 2


def put(key, value):
    cache[key] = value
    cache.move_to_end(key)
    if len(cache) > capacity:
        print("evict", cache.popitem(last=False)[0])


put("a", 1)
put("b", 2)
cache.move_to_end("a")          # get("a") counts as a use
put("c", 3)
print(list(cache))
```

<details>
<summary>Answer</summary>

```text
evict b
['a', 'c']
```

`b` is evicted: reading `a` made it more recent than `b`. A cache that did not reorder on `get` would have evicted `a`, the entry that was just used. That is why `get` is a **write**.

</details>

## When this shows up in an interview

| Rung | The idea they want to hear |
| :--- | :--- |
| LRU, O(1) | A hash map **and** a doubly linked list; the map points at nodes |
| LFU, O(1) | Frequency to a bucket of keys; track `min_freq` incrementally |
| Thread-safe | One lock; `get` mutates order so it is a write |
| Pluggable policy | An `EvictionPolicy` interface: Strategy |
| Rate limiter | Token bucket (bursts) versus sliding window (strict), and why |
| Testable | Inject the clock; never `sleep()` in tests |
| Distributed | An atomic read-modify-write in Redis (Lua), not `GET` then `SET` |

**The smells:** `list.remove(key)` in the cache (O(n)); `time.time()` baked into the limiter; `GET tokens`, compute, `SET tokens` against Redis.

```mermaid
flowchart TD
  M["map: key to node"] -.-> N1["node k3"]
  H["HEAD (most recent)"] <--> N1
  N1 <--> N2["node k1"]
  N2 <--> T["TAIL (evict)"]
```

| Policy | Evicts | Structure | Best for | Weakness |
| :--- | :--- | :--- | :--- | :--- |
| **LRU** | Least recently used | map and doubly linked list | Sessions, general caches | A scan flushes the hot set |
| **LFU** | Least frequently used (ties: oldest) | map, freq buckets and `min_freq` | A stable hot set (CDN, catalog) | Old popular items never leave |
| **FIFO** | Oldest inserted | map and queue | Simple buffers | Ignores usage |
| **TinyLFU / ARC** | Adaptive | Sketches or four lists | Production caches | Mention it, do not implement it |

## Step 1: LRU by hand

### By hand

Why a map **and** a list? The map gives O(1) lookup but no order. The list gives O(1) "move to front" and "remove from the tail" *if you hold the node*, and the map stores exactly those node pointers. Dummy head and tail **sentinels** remove every "is it first or last?" branch.

### Step 1: the node-level code

```python
class Node:
    def __init__(self, key=None, value=None):
        self.key, self.value, self.prev, self.next = key, value, None, None


class LRU:
    def __init__(self, capacity):
        self.capacity, self.map = capacity, {}
        self.head, self.tail = Node(), Node()
        self.head.next, self.tail.prev = self.tail, self.head

    def _remove(self, node):
        node.prev.next, node.next.prev = node.next, node.prev

    def _push_front(self, node):
        node.next, node.prev = self.head.next, self.head
        self.head.next.prev = node
        self.head.next = node

    def get(self, key):
        if key not in self.map:
            return None
        node = self.map[key]
        self._remove(node)
        self._push_front(node)
        return node.value

    def put(self, key, value):
        if key in self.map:
            self._remove(self.map[key])
        elif len(self.map) == self.capacity:
            victim = self.tail.prev
            self._remove(victim)
            del self.map[victim.key]
        node = self.map[key] = Node(key, value)
        self._push_front(node)

    def order(self):
        out, node = [], self.head.next
        while node is not self.tail:
            out.append(node.key)
            node = node.next
        return out


c = LRU(2)
c.put("a", 1)
c.put("b", 2)
c.get("a")
c.put("c", 3)
print(c.order(), c.get("b"))
```

```text
['c', 'a'] None
```

After `get a` the order is `a, b` (newest first); inserting `c` evicts the tail, `b`, and a later `get b` is a miss. Every operation touches a constant number of pointers, so both are O(1). A singly linked list would make removal O(n) because you need the previous node.

## Step 2: LFU by hand

### By hand

LFU evicts the **least frequently** used key, breaking ties by **least recently**. Keep a map from key to frequency, buckets from frequency to an ordered set of keys, and `min_freq`. Touching a key moves it from bucket *f* to *f + 1*; if bucket *f* empties it is deleted, and if *f* was `min_freq`, then `min_freq = f + 1`. A new key always sets `min_freq = 1`. **Never scan** for the minimum.

### Step 1: buckets and min_freq

```python
from collections import OrderedDict, defaultdict


class LFU:
    def __init__(self, capacity):
        self.capacity, self.vals, self.freq = capacity, {}, {}
        self.buckets = defaultdict(OrderedDict)
        self.min_freq = 0

    def _touch(self, key):
        f = self.freq[key]
        del self.buckets[f][key]
        if not self.buckets[f]:
            del self.buckets[f]
            if self.min_freq == f:
                self.min_freq = f + 1
        self.freq[key] = f + 1
        self.buckets[f + 1][key] = None

    def get(self, key):
        if key not in self.vals:
            return None
        self._touch(key)
        return self.vals[key]

    def put(self, key, value):
        if key in self.vals:
            self.vals[key] = value
            self._touch(key)
            return
        if len(self.vals) == self.capacity:
            victim, _ = self.buckets[self.min_freq].popitem(last=False)
            if not self.buckets[self.min_freq]:
                del self.buckets[self.min_freq]
            del self.vals[victim], self.freq[victim]
        self.vals[key], self.freq[key], self.min_freq = value, 1, 1
        self.buckets[1][key] = None


c = LFU(2)
c.put("a", 1)
c.put("b", 2)
c.get("a")
c.get("a")
c.put("c", 3)
print(sorted(c.vals), c.freq, c.min_freq)
c.put("d", 4)
print(sorted(c.vals))
```

```text
['a', 'c'] {'a': 3, 'c': 1} 1
['a', 'd']
```

`a` has frequency 3, `b` 1, so inserting `c` evicts `b`. Then `c` (frequency 1) is the least frequent and is evicted for `d`, even though it is the newest: that is LFU's known weakness, and the reason for aging and TinyLFU. Empty buckets are deleted and `min_freq` moves incrementally, which is the whole performance story.

## Step 3: the policy is a Strategy, the cache is bounded by weight

### By hand

If asked to "support LRU and LFU", move the ordering logic into an `EvictionPolicy` (`on_access`, `on_insert`, `on_remove`, `victim`); the `Cache` keeps the map and the lock. Real caches are also bounded by **size**, not count: one insert can evict several entries, and an entry heavier than the whole cache must be refused before anything is evicted.

### Step 1: eviction by weight

```python
from collections import OrderedDict

capacity, used = 10, 0
items = OrderedDict()                      # key -> weight, oldest first
for key, weight in [("a", 4), ("b", 4), ("c", 4), ("d", 9)]:
    items[key] = weight
    used += weight
    evicted = []
    while used > capacity:
        old, w = items.popitem(last=False)
        used -= w
        evicted.append(old)
    print(key, "evicted", evicted, "used", used)
```

```text
a evicted [] used 4
b evicted [] used 8
c evicted ['a'] used 8
d evicted ['b', 'c'] used 9
```

Adding `c` made the total 12, so `a` went; adding `d` (weight 9) evicted both `b` and `c` to get under 10. You write this with replacement, a too-heavy guard and recency refresh in the editor below.

## Step 4: a token bucket on an injected clock

### By hand

Each key has two numbers: `tokens` and `last_refill`. On every call, **refill lazily**: `tokens = min(capacity, tokens + elapsed × rate)`; if `tokens >= 1`, take one and allow, else reject. There is no background thread. Time comes from an **injected monotonic clock**, so tests call `clock.advance(2)` instead of `sleep(2)`, and an NTP jump cannot refill the bucket (also clamp `elapsed >= 0`).

### Step 1: a fake clock

```python
class Clock:
    def __init__(self):
        self.t = 0.0

    def now(self):
        return self.t

    def advance(self, seconds):
        self.t += seconds


class TokenBucket:
    def __init__(self, capacity, rate, clock):
        self.capacity, self.rate, self.clock = capacity, rate, clock
        self.tokens, self.last = float(capacity), clock.now()

    def allow(self):
        now = self.clock.now()
        self.tokens = min(self.capacity, self.tokens + max(0.0, now - self.last) * self.rate)
        self.last = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False


clock = Clock()
bucket = TokenBucket(3, 1, clock)
print([bucket.allow() for _ in range(5)])
clock.advance(2)
print([bucket.allow() for _ in range(3)])
```

```text
[True, True, True, False, False]
[True, True, False]
```

A burst of three is allowed, the next two are rejected, and after 2 simulated seconds two more tokens exist: the long-run rate is bounded by the refill rate and bursts by the capacity, with no sleeping in the test. The keyed, exact-integer version with a retry-after hint is the third problem in the editor below.

## Step 5: the boundary burst and the sliding window counter

### By hand

A **fixed window** of 4 per 10 time units forgets everything at `t = 10`: a client can send 4 at `t = 9` and 4 more at `t = 10`, which is 8 in two ticks. The **sliding window counter** keeps the previous window's count too and weights it by how much of that window still overlaps: `estimate = previous × (window − elapsed) / window + current`.

### Step 1: compare the two

```python
def fixed_window(times, limit=4, window=10):
    counts, out = {}, []
    for t in times:
        w = t // window
        ok = counts.get(w, 0) < limit
        counts[w] = counts.get(w, 0) + ok
        out.append(ok)
    return out


def sliding_counter(times, limit=4, window=10):
    cur_id, cur, prev, out = None, 0, 0, []
    for t in times:
        w = t // window
        if cur_id is None:
            cur_id = w
        elif w == cur_id + 1:
            prev, cur, cur_id = cur, 0, w
        elif w > cur_id + 1:
            prev, cur, cur_id = 0, 0, w
        elapsed = t - cur_id * window
        ok = prev * (window - elapsed) + cur * window + window <= limit * window
        cur += ok
        out.append(ok)
    return out


times = [6, 7, 8, 9, 10, 11, 12, 13]
print(fixed_window(times))
print(sliding_counter(times))
```

```text
[True, True, True, True, True, True, True, True]
[True, True, True, True, False, False, False, True]
```

The fixed window lets all four requests at `10..13` through right after four at `6..9`: eight in eight time units against a limit of four per ten. The sliding counter denies `10, 11, 12` because the previous window still counts almost fully, and allows `13` once enough of it has slid out. You write the integer version, which also refuses time going backwards, in the editor below.

## Step 6: the full code, cache

````carousel
```python
from __future__ import annotations

import threading
from abc import ABC, abstractmethod
from collections import OrderedDict
from typing import Generic, Hashable, Optional, TypeVar

K = TypeVar("K", bound=Hashable)
V = TypeVar("V")


# ── LRU: dict + doubly linked list with sentinels ─────────────────────
class _Node(Generic[K, V]):
    __slots__ = ("key", "value", "prev", "next")

    def __init__(self, key: Optional[K] = None, value: Optional[V] = None) -> None:
        self.key, self.value = key, value
        self.prev: Optional[_Node] = None
        self.next: Optional[_Node] = None


class LRUCache(Generic[K, V]):
    def __init__(self, capacity: int) -> None:
        if capacity <= 0:
            raise ValueError("capacity must be positive")
        self._cap = capacity
        self._lock = threading.Lock()              # get() reorders, so get() needs it too
        self._map: dict[K, _Node] = {}
        self._head, self._tail = _Node(), _Node()  # sentinels: no first/last special cases
        self._head.next, self._tail.prev = self._tail, self._head

    def _unlink(self, n: _Node) -> None:
        n.prev.next, n.next.prev = n.next, n.prev

    def _push_front(self, n: _Node) -> None:
        n.prev, n.next = self._head, self._head.next
        self._head.next.prev = n
        self._head.next = n

    def get(self, key: K, default: Optional[V] = None) -> Optional[V]:
        with self._lock:
            node = self._map.get(key)
            if node is None:
                return default
            self._unlink(node)
            self._push_front(node)                 # now most recently used
            return node.value

    def put(self, key: K, value: V) -> None:
        with self._lock:
            node = self._map.get(key)
            if node is not None:
                node.value = value
                self._unlink(node)
                self._push_front(node)
                return
            if len(self._map) >= self._cap:
                lru = self._tail.prev              # least recently used
                self._unlink(lru)
                del self._map[lru.key]
            node = _Node(key, value)
            self._map[key] = node
            self._push_front(node)

    def __len__(self) -> int:
        with self._lock:
            return len(self._map)


# ── LFU: freq -> ordered bucket, min_freq tracked incrementally ───────
class LFUCache(Generic[K, V]):
    def __init__(self, capacity: int) -> None:
        if capacity <= 0:
            raise ValueError("capacity must be positive")
        self._cap = capacity
        self._lock = threading.Lock()
        self._vals: dict[K, V] = {}
        self._freq: dict[K, int] = {}
        self._buckets: dict[int, OrderedDict[K, None]] = {}   # oldest first within a bucket
        self._min = 0

    def _touch(self, key: K) -> None:
        f = self._freq[key]
        bucket = self._buckets[f]
        del bucket[key]
        if not bucket:
            del self._buckets[f]                   # never leave empty buckets behind
            if self._min == f:
                self._min = f + 1                  # O(1): no scanning for the minimum
        self._freq[key] = f + 1
        self._buckets.setdefault(f + 1, OrderedDict())[key] = None

    def get(self, key: K, default: Optional[V] = None) -> Optional[V]:
        with self._lock:
            if key not in self._vals:
                return default
            self._touch(key)
            return self._vals[key]

    def put(self, key: K, value: V) -> None:
        with self._lock:
            if key in self._vals:
                self._vals[key] = value
                self._touch(key)
                return
            if len(self._vals) >= self._cap:
                bucket = self._buckets[self._min]
                victim, _ = bucket.popitem(last=False)   # lowest freq, oldest in that bucket
                if not bucket:
                    del self._buckets[self._min]
                del self._vals[victim], self._freq[victim]
            self._vals[key] = value
            self._freq[key] = 1
            self._buckets.setdefault(1, OrderedDict())[key] = None
            self._min = 1                                # a new key always has frequency 1


# ── Strategy: pluggable eviction policy ──────────────────────────────
class EvictionPolicy(ABC, Generic[K]):
    @abstractmethod
    def on_insert(self, key: K) -> None: ...
    @abstractmethod
    def on_access(self, key: K) -> None: ...
    @abstractmethod
    def on_remove(self, key: K) -> None: ...
    @abstractmethod
    def victim(self) -> K: ...


class LruPolicy(EvictionPolicy[K]):
    def __init__(self) -> None:
        self._order: OrderedDict[K, None] = OrderedDict()   # oldest first

    def on_insert(self, key: K) -> None: self._order[key] = None
    def on_access(self, key: K) -> None: self._order.move_to_end(key)
    def on_remove(self, key: K) -> None: self._order.pop(key, None)
    def victim(self) -> K: return next(iter(self._order))


class Cache(Generic[K, V]):
    """Map + lock live here. Ordering knowledge lives in the policy."""

    def __init__(self, capacity: int, policy: EvictionPolicy[K]) -> None:
        self._cap, self._policy = capacity, policy
        self._data: dict[K, V] = {}
        self._lock = threading.Lock()

    def get(self, key: K, default: Optional[V] = None) -> Optional[V]:
        with self._lock:
            if key not in self._data:
                return default
            self._policy.on_access(key)
            return self._data[key]

    def put(self, key: K, value: V) -> None:
        with self._lock:
            if key in self._data:
                self._data[key] = value
                self._policy.on_access(key)
                return
            if len(self._data) >= self._cap:
                victim = self._policy.victim()
                self._policy.on_remove(victim)
                del self._data[victim]
            self._data[key] = value
            self._policy.on_insert(key)


if __name__ == "__main__":
    lru = LRUCache[str, int](2)
    lru.put("k1", 1); lru.put("k2", 2)
    lru.get("k1")                       # k2 is now least recent
    lru.put("k3", 3)                    # evicts k2
    print("lru:", lru.get("k2"), lru.get("k1"), lru.get("k3"))     # None 1 3

    lfu = LFUCache[str, int](2)
    lfu.put("a", 1); lfu.put("b", 2)
    lfu.get("a")                        # a: freq 2, b: freq 1
    lfu.put("c", 3)                     # evicts b (lowest frequency)
    print("lfu:", lfu.get("b"), lfu.get("a"), lfu.get("c"))        # None 1 3

    lfu2 = LFUCache[str, int](2)
    lfu2.put("a", 1); lfu2.put("b", 2)  # both freq 1; a is older
    lfu2.put("c", 3)                    # tie -> evict the oldest (a)
    print("tie:", lfu2.get("a"), lfu2.get("b"), lfu2.get("c"))     # None 2 3

    plug = Cache[str, int](2, LruPolicy())
    plug.put("x", 1); plug.put("y", 2); plug.get("x"); plug.put("z", 3)
    print("policy:", plug.get("y"), plug.get("x"), plug.get("z"))  # None 1 3
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Linq;

// ── LRU: Dictionary + LinkedList (framework's doubly linked list) ─────
public sealed class LruCache<K, V> where K : notnull
{
    private readonly int _cap;
    private readonly object _gate = new();                 // TryGet reorders => needs the lock too
    private readonly Dictionary<K, LinkedListNode<KeyValuePair<K, V>>> _map = new();
    private readonly LinkedList<KeyValuePair<K, V>> _order = new();   // First = most recent

    public LruCache(int capacity)
    {
        if (capacity <= 0) throw new ArgumentOutOfRangeException(nameof(capacity));
        _cap = capacity;
    }

    public bool TryGet(K key, out V value)
    {
        lock (_gate)
        {
            if (!_map.TryGetValue(key, out var node)) { value = default!; return false; }
            _order.Remove(node);
            _order.AddFirst(node);                         // reuse the node: no allocation
            value = node.Value.Value;
            return true;
        }
    }

    public void Put(K key, V value)
    {
        lock (_gate)
        {
            if (_map.TryGetValue(key, out var node))
            {
                node.Value = new KeyValuePair<K, V>(key, value);
                _order.Remove(node);
                _order.AddFirst(node);
                return;
            }
            if (_map.Count >= _cap)
            {
                var lru = _order.Last!;                    // least recently used
                _order.RemoveLast();
                _map.Remove(lru.Value.Key);
            }
            _map[key] = _order.AddFirst(new KeyValuePair<K, V>(key, value));
        }
    }

    public int Count { get { lock (_gate) return _map.Count; } }
}

// ── LFU: freq -> LinkedList of keys (front = newest), min_freq incremental ──
public sealed class LfuCache<K, V> where K : notnull
{
    private sealed class Entry
    {
        public V Value = default!;
        public int Freq = 1;
        public LinkedListNode<K> Node = null!;
    }

    private readonly int _cap;
    private readonly object _gate = new();
    private readonly Dictionary<K, Entry> _items = new();
    private readonly Dictionary<int, LinkedList<K>> _buckets = new();
    private int _minFreq;

    public LfuCache(int capacity)
    {
        if (capacity <= 0) throw new ArgumentOutOfRangeException(nameof(capacity));
        _cap = capacity;
    }

    private void Touch(Entry e)
    {
        var old = _buckets[e.Freq];
        old.Remove(e.Node);
        if (old.Count == 0)
        {
            _buckets.Remove(e.Freq);                       // never keep empty buckets
            if (_minFreq == e.Freq) _minFreq++;            // O(1) min tracking
        }
        e.Freq++;
        if (!_buckets.TryGetValue(e.Freq, out var next)) _buckets[e.Freq] = next = new LinkedList<K>();
        next.AddFirst(e.Node);                             // newest at the front
    }

    public bool TryGet(K key, out V value)
    {
        lock (_gate)
        {
            if (!_items.TryGetValue(key, out var e)) { value = default!; return false; }
            Touch(e);
            value = e.Value;
            return true;
        }
    }

    public void Put(K key, V value)
    {
        lock (_gate)
        {
            if (_items.TryGetValue(key, out var existing))
            {
                existing.Value = value;
                Touch(existing);
                return;
            }
            if (_items.Count >= _cap)
            {
                var bucket = _buckets[_minFreq];
                var victim = bucket.Last!;                 // oldest within the lowest frequency
                bucket.RemoveLast();
                if (bucket.Count == 0) _buckets.Remove(_minFreq);
                _items.Remove(victim.Value);
            }
            var entry = new Entry { Value = value };
            entry.Node = new LinkedListNode<K>(key);
            if (!_buckets.TryGetValue(1, out var ones)) _buckets[1] = ones = new LinkedList<K>();
            ones.AddFirst(entry.Node);
            _items[key] = entry;
            _minFreq = 1;
        }
    }
}

// ── Strategy: pluggable eviction policy ──────────────────────────────
public interface IEvictionPolicy<K> where K : notnull
{
    void OnInsert(K key);
    void OnAccess(K key);
    void OnRemove(K key);
    K Victim();
}

public sealed class LruPolicy<K> : IEvictionPolicy<K> where K : notnull
{
    private readonly LinkedList<K> _order = new();         // First = most recent
    private readonly Dictionary<K, LinkedListNode<K>> _nodes = new();

    public void OnInsert(K key) => _nodes[key] = _order.AddFirst(key);
    public void OnAccess(K key) { var n = _nodes[key]; _order.Remove(n); _order.AddFirst(n); }
    public void OnRemove(K key) { if (_nodes.Remove(key, out var n)) _order.Remove(n); }
    public K Victim() => _order.Last!.Value;
}

public sealed class Cache<K, V> where K : notnull
{
    private readonly int _cap;
    private readonly IEvictionPolicy<K> _policy;
    private readonly Dictionary<K, V> _data = new();
    private readonly object _gate = new();

    public Cache(int capacity, IEvictionPolicy<K> policy) { _cap = capacity; _policy = policy; }

    public bool TryGet(K key, out V value)
    {
        lock (_gate)
        {
            if (!_data.TryGetValue(key, out value!)) return false;
            _policy.OnAccess(key);
            return true;
        }
    }

    public void Put(K key, V value)
    {
        lock (_gate)
        {
            if (_data.ContainsKey(key)) { _data[key] = value; _policy.OnAccess(key); return; }
            if (_data.Count >= _cap)
            {
                var victim = _policy.Victim();
                _policy.OnRemove(victim);
                _data.Remove(victim);
            }
            _data[key] = value;
            _policy.OnInsert(key);
        }
    }
}
```
````

## Step 7: the full code, limiter

````carousel
```python
from __future__ import annotations

import threading
import time
from abc import ABC, abstractmethod
from collections import deque
from typing import Callable

Clock = Callable[[], float]           # returns seconds; use a MONOTONIC source in production


class FakeClock:
    """Tests call advance(); nobody sleeps."""

    def __init__(self, start: float = 0.0) -> None:
        self.t = start

    def __call__(self) -> float:
        return self.t

    def advance(self, seconds: float) -> None:
        self.t += seconds


class RateLimiter(ABC):
    @abstractmethod
    def allow(self, key: str) -> bool: ...


class TokenBucketLimiter(RateLimiter):
    """Bursts up to `capacity`; long-run average = `refill_per_sec`."""

    def __init__(self, capacity: int, refill_per_sec: float, clock: Clock = time.monotonic) -> None:
        self._cap, self._rate, self._clock = float(capacity), refill_per_sec, clock
        self._lock = threading.Lock()
        self._state: dict[str, tuple[float, float]] = {}      # key -> (tokens, last_refill)

    def allow(self, key: str) -> bool:
        with self._lock:                                      # read clock INSIDE the lock
            now = self._clock()
            tokens, last = self._state.get(key, (self._cap, now))
            tokens = min(self._cap, tokens + max(0.0, now - last) * self._rate)
            allowed = tokens >= 1.0
            if allowed:
                tokens -= 1.0
            self._state[key] = (tokens, now)
            return allowed


class FixedWindowLimiter(RateLimiter):
    """Cheap, but allows 2x the limit around a window boundary."""

    def __init__(self, limit: int, window_sec: float, clock: Clock = time.monotonic) -> None:
        self._limit, self._window, self._clock = limit, window_sec, clock
        self._lock = threading.Lock()
        self._state: dict[str, tuple[int, int]] = {}          # key -> (window_id, count)

    def allow(self, key: str) -> bool:
        with self._lock:
            window_id = int(self._clock() // self._window)
            wid, count = self._state.get(key, (window_id, 0))
            if wid != window_id:
                count = 0
            if count >= self._limit:
                self._state[key] = (window_id, count)
                return False
            self._state[key] = (window_id, count + 1)
            return True


class SlidingWindowLogLimiter(RateLimiter):
    """Exact. Memory O(limit) per key."""

    def __init__(self, limit: int, window_sec: float, clock: Clock = time.monotonic) -> None:
        self._limit, self._window, self._clock = limit, window_sec, clock
        self._lock = threading.Lock()
        self._log: dict[str, deque[float]] = {}

    def allow(self, key: str) -> bool:
        with self._lock:
            now = self._clock()
            q = self._log.setdefault(key, deque())
            cutoff = now - self._window
            while q and q[0] <= cutoff:                       # drop timestamps outside the window
                q.popleft()
            if len(q) >= self._limit:
                return False
            q.append(now)
            return True


class SlidingWindowCounterLimiter(RateLimiter):
    """Approximate: weighs the previous fixed window by how much of it still overlaps."""

    def __init__(self, limit: int, window_sec: float, clock: Clock = time.monotonic) -> None:
        self._limit, self._window, self._clock = limit, window_sec, clock
        self._lock = threading.Lock()
        self._state: dict[str, tuple[int, int, int]] = {}     # key -> (window_id, current, previous)

    def allow(self, key: str) -> bool:
        with self._lock:
            now = self._clock()
            wid = int(now // self._window)
            cur_id, cur, prev = self._state.get(key, (wid, 0, 0))
            if wid != cur_id:
                prev = cur if wid == cur_id + 1 else 0        # skipped windows => previous is 0
                cur, cur_id = 0, wid
            overlap = 1.0 - (now % self._window) / self._window
            estimated = prev * overlap + cur
            if estimated + 1 > self._limit:
                self._state[key] = (cur_id, cur, prev)
                return False
            self._state[key] = (cur_id, cur + 1, prev)
            return True


if __name__ == "__main__":
    clock = FakeClock()
    tb = TokenBucketLimiter(capacity=5, refill_per_sec=1, clock=clock)
    print([tb.allow("u") for _ in range(6)])        # [True x5, False]
    clock.advance(2)
    print([tb.allow("u") for _ in range(3)])        # [True, True, False]  (2 tokens refilled)
    clock.advance(1000)
    print(sum(tb.allow("u") for _ in range(10)))    # 5  (never exceeds capacity)

    # Boundary burst: limit 5 per 10 s. 5 hits at t=9.9, 5 more at t=10.1.
    for name, lim in [("fixed", FixedWindowLimiter(5, 10, FakeClock())),
                      ("log", SlidingWindowLogLimiter(5, 10, FakeClock())),
                      ("counter", SlidingWindowCounterLimiter(5, 10, FakeClock()))]:
        c = lim._clock
        c.t = 9.9
        first = sum(lim.allow("u") for _ in range(5))
        c.t = 10.1
        second = sum(lim.allow("u") for _ in range(5))
        print(f"{name:8s} allowed {first} + {second} = {first + second} within 0.2 s")
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;

public interface IClock { long NowMs { get; } }                    // monotonic milliseconds

public sealed class SystemClock : IClock { public long NowMs => Environment.TickCount64; }

public sealed class FakeClock : IClock
{
    public long NowMs { get; private set; }
    public void Advance(long ms) => NowMs += ms;                   // tests: no sleeping
}

public interface IRateLimiter { bool Allow(string key); }

public sealed class TokenBucketLimiter : IRateLimiter
{
    private readonly double _capacity, _refillPerSec;
    private readonly IClock _clock;
    private readonly object _gate = new();
    private readonly Dictionary<string, (double Tokens, long LastMs)> _state = new();

    public TokenBucketLimiter(int capacity, double refillPerSec, IClock? clock = null)
    {
        _capacity = capacity;
        _refillPerSec = refillPerSec;
        _clock = clock ?? new SystemClock();
    }

    public bool Allow(string key)
    {
        lock (_gate)                                                // clock read, refill, decide, store: one step
        {
            long now = _clock.NowMs;
            var (tokens, last) = _state.TryGetValue(key, out var s) ? s : (_capacity, now);
            double elapsedSec = Math.Max(0, now - last) / 1000.0;
            tokens = Math.Min(_capacity, tokens + elapsedSec * _refillPerSec);
            bool allowed = tokens >= 1.0;
            if (allowed) tokens -= 1.0;
            _state[key] = (tokens, now);
            return allowed;
        }
    }
}

public sealed class SlidingWindowLogLimiter : IRateLimiter
{
    private readonly int _limit;
    private readonly long _windowMs;
    private readonly IClock _clock;
    private readonly object _gate = new();
    private readonly Dictionary<string, Queue<long>> _log = new();

    public SlidingWindowLogLimiter(int limit, TimeSpan window, IClock? clock = null)
    {
        _limit = limit;
        _windowMs = (long)window.TotalMilliseconds;
        _clock = clock ?? new SystemClock();
    }

    public bool Allow(string key)
    {
        lock (_gate)
        {
            long now = _clock.NowMs;
            if (!_log.TryGetValue(key, out var q)) _log[key] = q = new Queue<long>();
            while (q.Count > 0 && q.Peek() <= now - _windowMs) q.Dequeue();   // drop expired
            if (q.Count >= _limit) return false;
            q.Enqueue(now);
            return true;
        }
    }
}
```
````

**Distributed version, the one line that matters:** `GET` tokens, compute, `SET` tokens across pods is a check-then-act race (two pods read `5`, both write `4`, two requests allowed for one token). Do the whole thing in **one Redis Lua script**; Redis runs scripts one at a time, so there is no interleaving:

```lua
-- KEYS[1] = bucket key; ARGV = capacity, refill_per_sec, now_ms
local data   = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local cap    = tonumber(ARGV[1])
local rate   = tonumber(ARGV[2])
local now    = tonumber(ARGV[3])
local tokens = tonumber(data[1]) or cap
local ts     = tonumber(data[2]) or now
tokens = math.min(cap, tokens + math.max(0, now - ts) / 1000 * rate)
local allowed = 0
if tokens >= 1 then tokens = tokens - 1; allowed = 1 end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
redis.call('PEXPIRE', KEYS[1], math.ceil(cap / rate * 1000) * 2)   -- idle keys clean themselves up
return allowed
```

## Rate-limiting algorithms

| Algorithm | State per key | Bursts | Boundary problem | Precision | Use when |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Token bucket** | `tokens`, `last_refill` | Yes, up to capacity | None | Good | The default for APIs: short bursts, bounded average |
| **Leaky bucket** | queue and drain rate | Smoothed out | None | Good | A **steady** output rate to a fragile downstream |
| **Fixed window counter** | `count`, `window_id` | Yes | **2x burst across the boundary** | Poor | Cheap and rough |
| **Sliding window log** | every timestamp | No | None | Exact | Small limits; memory O(limit) per key |
| **Sliding window counter** | two counters | Mostly no | Approximately none | Close | Large limits at scale; O(1) memory |

## Edges and when not to use these

- **Cache `None` values.** `get` returning `None` is ambiguous (missing versus stored). Use a sentinel or a `(found, value)` return.
- **TTL.** Store an expiry per entry; check on `get` (lazy) and sweep occasionally. TTL and capacity eviction are independent: expired entries leave first.
- **Cache stampede.** 1,000 requests miss the same key and all hit the DB. Single-flight (one loader per key) plus jittered TTLs.
- **LFU staleness.** An item hit 10,000 times last week never leaves. Age the counts (halve them periodically) or use TinyLFU.
- **Scan pollution in LRU.** One big scan flushes the hot set. Mention segmented LRU, 2Q or ARC.
- **Limiter state growth.** One entry per key forever: expire idle keys, or keep the state in an LRU cache.
- **Cost-based limits.** `allow(key, cost=3)` takes *n* tokens through the same code path.
- **Fail open or closed?** If Redis is down, *open* protects availability and *closed* protects the backend. Decide per endpoint and say it.

| Situation | Do this instead |
| :--- | :--- |
| Python and "just LRU" | `functools.lru_cache` or `OrderedDict.move_to_end`, and still explain map and list |
| One process, 10 req/s | A semaphore or a sleep-based throttle; no per-key state |
| A strictly smooth outflow | A leaky bucket, not a token bucket |
| Huge scale, small accuracy loss OK | The sliding window **counter**, not the log |

## Which tool?

| You see | Do this |
| :--- | :--- |
| "O(1) get and put, evict oldest-used" | Map and doubly linked list |
| "Evict the least popular" | LFU buckets and `min_freq` |
| "Bounded by memory, not count" | Evict by total weight |
| "100 per minute per user, bursts OK" | A token bucket on an injected clock |
| "Strict, no boundary burst" | Sliding window (counter or log) |
| "Ten servers" | One atomic Lua script, with an expiry |

## A recipe

```mermaid
flowchart TD
  A["Map plus order"] --> B["One lock, one method"]
  B --> C["EvictionPolicy Strategy"]
  C --> D["Limiter: injected clock"]
  D --> E["Atomic per-key step"]
  E --> F["Expire idle keys"]
```

## Tricks and traps

> [!pitfall]
> **The LFU that scanned.** A flash-sale catalog cache used a hand-rolled LFU. Two bugs: empty frequency buckets were never deleted, and `min_freq` was found by **scanning** every bucket key on each eviction. With 500,000 distinct counts, `put` went from microseconds to about 2 seconds. Pods ran out of memory and crash-looped; all traffic fell through to Postgres at once and took it down (a stampede). **Fix:** delete empty buckets; update `min_freq` incrementally; wrap loads in single-flight; add a circuit breaker so a sick cache cannot take down the database.

| Anti-pattern | Fix |
| :--- | :--- |
| `list.remove(key)` or `list.index` in the cache | A map to nodes: O(1) |
| Reading with no lock because "it is just a get" | `get` reorders: take the lock |
| Scanning for `min_freq` | Track it incrementally |
| Leaving empty LFU buckets | Delete them: a slow leak |
| `time.time()` inside the limiter | Inject a monotonic clock |
| `time.sleep` in tests | Advance a fake clock |
| `GET` then `SET` on Redis | A Lua script, or `INCR` with `EXPIRE` |
| A fixed window called "100/min" | A client gets 200 around the boundary |
| Unbounded per-key limiter state | Expire idle keys |
| A cache key built by string concatenation | `"12" + "en_US"` collides with `"12e" + "n_US"`: use a structured key |

## Real-world examples

- **Redis, Memcached, Caffeine, Postgres buffer cache:** LRU variants, TinyLFU and clock algorithms.
- **API gateways and Stripe, GitHub, Cloudflare:** token buckets and sliding windows with `Retry-After`.
- **CDNs:** LFU-like popularity with TTLs and admission filters.
- **Operating systems:** page replacement is the same eviction problem.

## Practice

Try each item before opening the answer.

### 1. By hand

An LFU holds `a` (frequency 3) and `b` (frequency 1), capacity 2. You `get b` twice, then `put c`. Which key is evicted?

<details>
<summary>Answer</summary>

`b` now has frequency 3, tying with `a`; ties go to the **least recently used**, and `a` was used longer ago, so `a` is evicted.

</details>

### 2. Predict the output

```python
tokens, capacity, rate = 0.0, 3, 2
elapsed = 5
tokens = min(capacity, tokens + elapsed * rate)
print(tokens)
```

<details>
<summary>Answer</summary>

```text
3
```

`0 + 5 × 2 = 10`, but the bucket holds at most `3`, so a long idle time never builds up more than a full burst.

</details>

### 3. Find the bug

```python
def allow(redis, key):
    tokens = int(redis.get(key) or 0)
    if tokens > 0:
        redis.set(key, tokens - 1)
        return True
    return False
```

What goes wrong with ten app servers?

<details>
<summary>Answer</summary>

Two servers can read the same `tokens` before either writes, so both allow a request for one token. Do the whole read-compute-write in one atomic step (a Lua script, or `DECR` and check the result), and give the key an expiry.

</details>

### 4. Why one lock for the whole cache?

<details>
<summary>Answer</summary>

The map and the list must change together, and `get` changes the list. A read-write lock does not help because every reader becomes a writer; to scale, shard the keys across several independent caches.

</details>

### 5. When is the token bucket the wrong choice?

<details>
<summary>Answer</summary>

When the downstream needs a strictly smooth rate: bursts of up to `capacity` are exactly what a token bucket permits, so use a leaky bucket (a queue and a fixed drain) instead.

</details>

### 6. Idle keys

<details>
<summary>Answer</summary>

A bucket that would be full again is indistinguishable from a new key, so it can be deleted. Without cleanup an attacker with a million keys is a memory attack.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[LRU Cache Bounded by Total Weight](/practice/code/weighted-lru-cache/):** one insert can evict several entries; a too-heavy one changes nothing.
- **[Sliding Window Counter: Two Numbers, No Boundary Burst](/practice/code/sliding-window-counter-limiter/):** the weighted previous window, in integers.
- **[Per-Key Token Buckets with Retry-After and Cleanup](/practice/code/keyed-bucket-retry-after/):** exact milli-token arithmetic and idle-key cleanup.

The classics: [LRU Cache](/practice/code/lld-lru-cache/), [LFU Cache](/practice/code/lld-lfu-cache/) and [Sliding Window Rate Limiter](/practice/code/lld-sliding-window-rate-limiter/).

## What you'd say in two minutes

> "For LRU I keep a hash map from key to node plus a doubly linked list ordered by recency, with sentinel head and tail so there are no edge cases. `get` moves the node to the front; `put` inserts at the front and, when full, removes the node before the tail sentinel and its map entry. Both are O(1). Because `get` reorders, it needs the same lock as `put`.
>
> LFU is a map from key to frequency, plus buckets from frequency to an ordered set of keys, plus `min_freq`. Touching a key moves it from bucket *f* to *f + 1*; if bucket *f* empties I delete it and, if it was the minimum, bump `min_freq`. Eviction pops the oldest key from the `min_freq` bucket, so ties go to LRU. I would mention LFU's staleness and TinyLFU.
>
> For rate limiting I default to a token bucket: two numbers per key, lazy refill, burst up to capacity, long-run rate bounded. Time comes from an injected monotonic clock. Fixed windows have the boundary double burst; the sliding window log is exact but costs memory; the sliding window counter is the cheap approximation. Across servers the read-modify-write must be one atomic Redis Lua script, and idle keys need an expiry."

## Mini interview Q&A

<details>
<summary><strong>1. Why a hash map and a doubly linked list for LRU? [BASIC]</strong></summary>

The map gives O(1) lookup of a node; the list gives O(1) move-to-front and remove-from-tail if you hold the node pointer. Singly linked would make removal O(n). Sentinels remove first and last special cases.

</details>

<details>
<summary><strong>2. Why is `get` a write? [BASIC]</strong></summary>

It moves the node, so it must be exclusive with `put`. A read-write lock does not help; shard keys across independent caches to scale.

</details>

<details>
<summary><strong>3. How does LFU stay O(1)? [TRICKY]</strong></summary>

Frequency buckets plus an incrementally tracked `min_freq`. A new key resets it to 1; when the minimum bucket empties it moves to `f + 1`. No scan.

</details>

<details>
<summary><strong>4. Support both LRU and LFU. [SCENARIO]</strong></summary>

An `EvictionPolicy` Strategy; the cache keeps the map and lock and asks the policy for a `victim`.

</details>

<details>
<summary><strong>5. Token bucket versus sliding window? [SCENARIO]</strong></summary>

Token bucket allows bursts up to capacity with two numbers per key; a sliding window is stricter. For large limits at scale, the sliding window counter gives close accuracy in O(1) memory.

</details>

<details>
<summary><strong>6. How do you test a limiter without sleeping? [BASIC]</strong></summary>

Inject a clock and advance it. Use a monotonic clock in production.

</details>

<details>
<summary><strong>7. The limiter runs on 10 servers. [SCENARIO]</strong></summary>

State goes in Redis and the read-refill-decide-write is one Lua script. `GET` then `SET` races. Add `PEXPIRE` so idle keys disappear.

</details>

<details>
<summary><strong>8. Redis is down. [TRICKY]</strong></summary>

Fail open protects availability; fail closed protects the backend. Decide per endpoint and say which.

</details>

## Quiz

1. Why does an LRU cache need both a map and a list?
   - A) The map gives lookup, the list gives O(1) reordering
   - B) The list gives lookup
   - C) The map gives ordering
   - D) It is a style choice
2. Why is `get` a write in an LRU?
   - A) It deletes the key
   - B) It logs the access
   - C) It copies the value
   - D) It reorders the list
3. How does LFU find the minimum frequency in O(1)?
   - A) By scanning the buckets
   - B) By tracking `min_freq` incrementally
   - C) By sorting
   - D) By a heap on every get
4. How does LFU break ties?
   - A) Randomly
   - B) By key name
   - C) By least recent use within the bucket
   - D) By insertion of the newest
5. What does a token bucket allow?
   - A) Only a steady rate
   - B) No bursts
   - C) Unlimited requests
   - D) Bursts up to capacity with a bounded long-run rate
6. What is the fixed-window boundary problem?
   - A) A client can send up to twice the limit across a window boundary
   - B) Windows never reset
   - C) Counters overflow
   - D) Clocks drift
7. Why must a distributed limiter use one atomic script?
   - A) Scripts are faster
   - B) `GET` then `SET` lets two servers allow one token twice
   - C) Redis forbids `GET`
   - D) To save memory
8. Why inject the clock?
   - A) To avoid time zones
   - B) Clocks are slow
   - C) Tests can advance time instead of sleeping
   - D) To make the limiter faster

<details>
<summary>Show Answer Key</summary>

1. **A**: lookup and O(1) reordering.
2. **D**: a hit reorders.
3. **B**: incremental `min_freq`.
4. **C**: LFU ties go to LRU.
5. **D**: bursts bounded by capacity.
6. **A**: up to twice the limit.
7. **B**: the read-modify-write races.
8. **C**: deterministic tests.

</details>

For more practice, take the full quiz set [Cache and rate limiter](/practice/quiz/lld-cache-and-rate-limiter/) (16 questions).

## Glossary

- **LRU / LFU:** evict the least recently or least frequently used entry.
- **Sentinel:** a dummy head or tail node that removes edge cases.
- **`min_freq`:** the smallest frequency with a non-empty LFU bucket.
- **Token bucket:** a counter that refills at a rate up to a capacity.
- **Sliding window counter:** two window counts weighted by overlap.
- **Single-flight:** one loader per missing key; the others wait.
- **Fail open / closed:** allow or reject when the limiter's store is down.

## One-page cheat sheet

> [!cheatsheet] LRU / LFU Cache & Rate Limiter — Master Cheat Sheet
> ### 1. O(1) Cache Structures & Policies
> - **LRU:** Hash map (`key → node`) + doubly linked list with sentinels (`O(1)` `get`/`put`). `get` mutates order, so use one lock (a read-write lock does not help).
> - **LFU:** `key → freq`, `freq → ordered bucket`, and incremental `min_freq` (new key sets `min_freq = 1`; delete empty buckets; break ties by oldest in bucket).
> - **Pluggable Policy & Weight:** `EvictionPolicy` Strategy (`on_access`, `on_insert`, `on_remove`, `victim`); for weighted entries, refuse `weight > capacity` *before* evicting.
>
> ### 2. Rate Limiters & Distributed Atomicity
> - **Token Bucket:** Track `tokens` and `last_refill`; refill lazily using an **injected monotonic clock**.
> - **Boundary Burst Fix:** Fixed windows allow a 2x burst at boundaries; sliding window counter (`prev * (w - elapsed) / w + cur`) smooths it cheaply.
> - **Distributed State:** Use one Redis Lua script (`read → refill → decide → write`) + `PEXPIRE` to expire idle keys (a full bucket equals a new key).
>
> ### 3. Interview Verification Checklist
> - [ ] Guard map + ordering structure behind a single lock
> - [ ] Update LFU `min_freq` incrementally without scanning buckets
> - [ ] Inject a monotonic clock into rate limiters and expire idle keys
> - [ ] Say aloud: *"Two structures in sync, one lock, one method; the limiter's clock is injected."*

## Check yourself

> [!check]
> - I can build an O(1) LRU with a map and a list
> - I can keep LFU's `min_freq` incrementally
> - I can bound a cache by weight
> - I can write a token bucket on an injected clock
> - I can explain the boundary burst and fix it
> - I can make a limiter atomic across servers

## Go deeper on the site

- [Behavioral Patterns I](../08-behavioral-patterns-i/README.md): Strategy
- [Concurrency-Safe Design](../10-concurrency-safe-design/README.md): one lock, one method
- [Ride-Sharing](../17-ride-sharing/README.md): short critical sections and an atomic claim

## Further reading

- [Python docs: `collections.OrderedDict`](https://docs.python.org/3/library/collections.html#collections.OrderedDict)
- [Redis: Lua scripting](https://redis.io/docs/latest/develop/interact/programmability/eval-intro/)
- [Caffeine: TinyLFU design](https://github.com/ben-manes/caffeine/wiki/Design)
- [Stripe: Scaling your API with rate limiters](https://stripe.com/blog/rate-limiters)

## Summary

- **O(1) synchronized cache:** Pair a hash map with a doubly linked list (LRU) or frequency-indexed ordered buckets with incremental `min_freq` (LFU) behind one lock, since `get()` is a write.
- **Pluggable eviction & weights:** Extract `EvictionPolicy` as a Strategy and reject items exceeding total capacity before evicting existing entries.
- **Deterministic rate limiting:** Implement token bucket with lazy refill on an injected monotonic clock, or use a sliding window counter to eliminate fixed-window 2x boundary bursts.
- **Distributed safety:** Execute multi-server rate-limit checks in a single atomic Redis Lua script and set `PEXPIRE` on idle keys to bound memory.

## Next

**[19 · Public API & Library Design](../19-api-library-design-and-di/README.md)**: builders, options and dependency injection.
