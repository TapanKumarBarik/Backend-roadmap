# LLD 38.2 (Order and payment state machine): a transition table with idempotent events, optimistic version checks, and an in-order event sequencer.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-38-02-order-payment-state-machine.py
LECTURE = 'lld/38-transactional-kv-and-order-state-machine/02-order-payment-state-machine/README.md'

PROBLEMS = [
P(
    slug='order38-transition-table', title='Order State Machine: A Table, Duplicate Events and History', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write an order whose legal moves live in one table, whose repeated events are ignored, and whose history records every move.',
    related=[
        {'slug': 'lld-order-state-machine', 'why': 'The same lifecycle with a different interface.'},
        {'slug': 'shipment-state-machine', 'why': 'The same ideas for a shipment.'},
    ],
    statement=r'''Write `Order(order_id)`, an order that moves through states only along legal edges.

The legal moves (and no others):

```text
CREATED   -> PAID, CANCELLED
PAID      -> SHIPPED, REFUNDED
SHIPPED   -> DELIVERED
DELIVERED, CANCELLED, REFUNDED: no moves (terminal)
```

- `Order` starts in `CREATED` with `version == 1`, an empty `history`, and the given `order_id`. `order_id` must be a non-empty `str` (`TypeError` for a non-string, `ValueError` for an empty one).
- `apply(event_id, target)` returns the string `"applied"` after a legal move and `"duplicate"` when this `event_id` was already applied. `event_id` is a non-empty `str` (same errors as above); `target` is a state name.
- An **applied** event sets `state` to `target`, adds `1` to `version` and appends `(old_state, new_state)` to `history`.
- A **duplicate** changes nothing, even when its move would no longer be legal.
- An illegal move (not in the table, or an unknown state name) raises `ValueError` and changes nothing; an event rejected this way is **not** remembered, so the same id can be tried again later.
- `history` returns a **new list** each time it is read.

**Example**

```python
o = Order("o1")
o.apply("e1", "PAID")       # 'applied'
o.apply("e1", "PAID")       # 'duplicate'
o.apply("e2", "DELIVERED")  # ValueError: not PAID -> DELIVERED
```''',
    starter=r'''class Order:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

o = Order("o1")
assert o.order_id == "o1" and o.state == "CREATED" and o.version == 1 and o.history == []
assert o.apply("e1", "PAID") == "applied"
assert o.state == "PAID" and o.version == 2 and o.history == [("CREATED", "PAID")]
assert o.apply("e1", "PAID") == "duplicate" and o.version == 2 and o.history == [("CREATED", "PAID")]
assert o.apply("e1", "CANCELLED") == "duplicate" and o.state == "PAID"
assert raises(ValueError, o.apply, "e2", "DELIVERED")
assert o.state == "PAID" and o.version == 2
assert raises(ValueError, o.apply, "e2", "CREATED") and raises(ValueError, o.apply, "e2", "PAID") and raises(ValueError, o.apply, "e2", "CANCELLED")
assert raises(ValueError, o.apply, "e2", "FLYING") and raises(ValueError, o.apply, "e2", "paid") and raises(ValueError, o.apply, "e2", "")
assert o.apply("e2", "SHIPPED") == "applied" and o.state == "SHIPPED" and o.version == 3
assert raises(ValueError, o.apply, "e3", "REFUNDED") and raises(ValueError, o.apply, "e3", "PAID")
assert o.apply("e1", "DELIVERED") == "duplicate" and o.state == "SHIPPED"
assert o.apply("e3", "DELIVERED") == "applied" and o.state == "DELIVERED" and o.version == 4
assert o.history == [("CREATED", "PAID"), ("PAID", "SHIPPED"), ("SHIPPED", "DELIVERED")]
for target in ("CREATED", "PAID", "SHIPPED", "DELIVERED", "CANCELLED", "REFUNDED"):
    assert raises(ValueError, o.apply, "late-" + target, target), target
assert o.version == 4
h = o.history
h.append(("X", "Y"))
assert len(o.history) == 3
c = Order("o2")
assert c.apply("a", "CANCELLED") == "applied" and c.state == "CANCELLED"
for target in ("CREATED", "PAID", "SHIPPED", "CANCELLED", "REFUNDED"):
    assert raises(ValueError, c.apply, "b", target), target
r = Order("o3")
assert raises(ValueError, r.apply, "x", "REFUNDED") and raises(ValueError, r.apply, "x", "SHIPPED") and raises(ValueError, r.apply, "x", "DELIVERED")
r.apply("p", "PAID")
assert r.apply("rf", "REFUNDED") == "applied" and r.state == "REFUNDED" and r.version == 3
assert r.apply("rf", "REFUNDED") == "duplicate" and r.version == 3
assert raises(ValueError, r.apply, "rf2", "REFUNDED") and r.version == 3
for target in ("CREATED", "PAID", "SHIPPED", "DELIVERED", "CANCELLED"):
    assert raises(ValueError, r.apply, "after-" + target, target), target
retry = Order("o4")
assert raises(ValueError, retry.apply, "same", "DELIVERED")
assert retry.apply("same", "PAID") == "applied" and retry.state == "PAID"
a, b = Order("a"), Order("b")
a.apply("e", "PAID")
assert b.state == "CREATED" and b.apply("e", "PAID") == "applied"
assert raises(ValueError, Order, "") and raises(TypeError, Order, 5) and raises(TypeError, Order, None)
assert raises(ValueError, o.apply, "", "PAID") and raises(TypeError, o.apply, 5, "PAID") and raises(TypeError, o.apply, None, "PAID")
assert raises(ValueError, Order("z").apply, "k", None) and raises(ValueError, Order("z").apply, "k", 5)''',
    solution=r'''ALLOWED = {
    "CREATED": {"PAID", "CANCELLED"},
    "PAID": {"SHIPPED", "REFUNDED"},
    "SHIPPED": {"DELIVERED"},
    "DELIVERED": set(),
    "CANCELLED": set(),
    "REFUNDED": set(),
}


def _check_id(value):
    if type(value) is not str:
        raise TypeError("id must be a string")
    if not value:
        raise ValueError("id must not be empty")


class Order:
    def __init__(self, order_id):
        _check_id(order_id)
        self.order_id = order_id
        self.state = "CREATED"
        self.version = 1
        self._history = []
        self._seen = set()

    @property
    def history(self):
        return list(self._history)

    def apply(self, event_id, target):
        _check_id(event_id)
        if event_id in self._seen:
            return "duplicate"
        if target not in ALLOWED[self.state]:
            raise ValueError("illegal move " + self.state + " -> " + str(target))
        self._history.append((self.state, target))
        self.state = target
        self.version += 1
        self._seen.add(event_id)
        return "applied"''',
    explanation=r'''The whole lifecycle is **data**: a dict from a state to the set of states it may move to. `apply` has one decision to make, and it asks the table, so adding a state never means editing a pile of `if` statements. Terminal states are simply states with an empty set.

Order matters in two places. The duplicate check comes **first**, so a webhook delivered twice is answered with `duplicate` even though the second delivery would be an illegal move by then. And the event id is remembered only **after** the move succeeds: an event that was rejected (it arrived too early) must be allowed to arrive again once the order has caught up. The `version` counts applied moves and is what the next problem uses for optimistic checks.''',
    hints=[
        r'''Write the moves as `{state: {allowed targets}}` and test `target in table[state]`.''',
        r'''Check the event id before the table, and remember it only after the move succeeded.''',
        r'''Return a copy of the history list so callers cannot edit it.''',
    ],
),
P(
    slug='order38-optimistic-save', title='Order Store: Optimistic Version Check on Every Save', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a store that only accepts a state change from a caller who saw the current version, so two writers cannot both win.',
    related=[
        {'slug': 'order38-transition-table', 'why': 'The transition table this store enforces.'},
        {'slug': 'lld-order-state-machine', 'why': 'The same lifecycle with a different interface.'},
    ],
    statement=r'''Write `VersionConflict` (an `Exception`) and `OrderStore`, which keeps orders and checks a version on every change.

Legal moves are the same as for a normal order:

```text
CREATED   -> PAID, CANCELLED
PAID      -> SHIPPED, REFUNDED
SHIPPED   -> DELIVERED
DELIVERED, CANCELLED, REFUNDED: no moves
```

- `create(order_id)` adds an order in state `CREATED` with version `1`. A repeated id raises `ValueError`.
- `get(order_id)` returns the tuple `(state, version)`. An unknown id raises `KeyError`.
- `save(order_id, new_state, expected_version)` moves the order and returns the **new version** (the old one plus 1).
  - Unknown order: `KeyError`.
  - If `expected_version` is not the current version, raise `VersionConflict` (it must **not** be a subclass of `ValueError`, `KeyError` or `TypeError`, so a caller can tell "retry" from "wrong") and change nothing. This check comes **before** the check of the move.
  - If the move is not legal (or `new_state` is not a state), raise `ValueError` and change nothing.
- `order_id` must be a non-empty `str` and `expected_version` an `int` (not a `bool`); otherwise `TypeError`.

**Example**

```python
s = OrderStore()
s.create("o1")
s.save("o1", "PAID", 1)       # 2
s.save("o1", "REFUNDED", 2)   # 3 (first refund wins)
s.save("o1", "REFUNDED", 2)   # VersionConflict (stale reader)
```''',
    starter=r'''class VersionConflict(Exception):
    pass


class OrderStore:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert issubclass(VersionConflict, Exception) and not issubclass(VersionConflict, (ValueError, KeyError, TypeError))
s = OrderStore()
s.create("o1")
assert s.get("o1") == ("CREATED", 1)
assert s.save("o1", "PAID", 1) == 2 and s.get("o1") == ("PAID", 2)
assert raises(VersionConflict, s.save, "o1", "SHIPPED", 1)
assert s.get("o1") == ("PAID", 2)
assert raises(VersionConflict, s.save, "o1", "SHIPPED", 3) and raises(VersionConflict, s.save, "o1", "SHIPPED", 0)
assert s.get("o1") == ("PAID", 2)
assert s.save("o1", "REFUNDED", 2) == 3 and s.get("o1") == ("REFUNDED", 3)
assert raises(VersionConflict, s.save, "o1", "REFUNDED", 2)
assert raises(ValueError, s.save, "o1", "REFUNDED", 3) and raises(ValueError, s.save, "o1", "PAID", 3) and raises(ValueError, s.save, "o1", "SHIPPED", 3)
assert s.get("o1") == ("REFUNDED", 3)
s.create("o2")
assert raises(ValueError, s.save, "o2", "SHIPPED", 1) and raises(ValueError, s.save, "o2", "DELIVERED", 1) and raises(ValueError, s.save, "o2", "REFUNDED", 1)
assert raises(ValueError, s.save, "o2", "CREATED", 1) and raises(ValueError, s.save, "o2", "NOPE", 1) and raises(ValueError, s.save, "o2", None, 1)
assert s.get("o2") == ("CREATED", 1)
assert raises(VersionConflict, s.save, "o2", "DELIVERED", 9)
assert raises(VersionConflict, s.save, "o2", "NOPE", 9)
assert s.save("o2", "PAID", 1) == 2 and s.save("o2", "SHIPPED", 2) == 3 and s.save("o2", "DELIVERED", 3) == 4
assert s.get("o2") == ("DELIVERED", 4)
assert raises(ValueError, s.save, "o2", "PAID", 4)
s.create("o3")
assert s.save("o3", "CANCELLED", 1) == 2
assert raises(ValueError, s.save, "o3", "PAID", 2)
s.create("o5")
s.save("o5", "PAID", 1)
for target in ("CREATED", "PAID", "DELIVERED", "CANCELLED"):
    assert raises(ValueError, s.save, "o5", target, 2), target
assert s.get("o5") == ("PAID", 2)
reader_a = s.get("o1")[1]
reader_b = s.get("o1")[1]
assert reader_a == reader_b == 3
assert raises(KeyError, s.get, "missing") and raises(KeyError, s.save, "missing", "PAID", 1)
assert raises(ValueError, s.create, "o1") and raises(ValueError, s.create, "o3")
assert s.get("o1") == ("REFUNDED", 3)
assert raises(ValueError, s.create, "") and raises(TypeError, s.create, 5) and raises(TypeError, s.create, None)
assert raises(TypeError, s.save, 5, "PAID", 1) and raises(TypeError, s.save, "o1", "PAID", "3") and raises(TypeError, s.save, "o1", "PAID", True) and raises(TypeError, s.save, "o1", "PAID", None) and raises(TypeError, s.save, "o1", "PAID", 3.0)
other = OrderStore()
other.create("o1")
assert other.get("o1") == ("CREATED", 1)''',
    solution=r'''ALLOWED = {
    "CREATED": {"PAID", "CANCELLED"},
    "PAID": {"SHIPPED", "REFUNDED"},
    "SHIPPED": {"DELIVERED"},
    "DELIVERED": set(),
    "CANCELLED": set(),
    "REFUNDED": set(),
}


class VersionConflict(Exception):
    pass


class OrderStore:
    def __init__(self):
        self._orders = {}

    def _check_id(self, order_id):
        if type(order_id) is not str:
            raise TypeError("order id must be a string")
        if not order_id:
            raise ValueError("order id must not be empty")

    def create(self, order_id):
        self._check_id(order_id)
        if order_id in self._orders:
            raise ValueError("order already exists")
        self._orders[order_id] = ["CREATED", 1]

    def get(self, order_id):
        state, version = self._orders[order_id]
        return (state, version)

    def save(self, order_id, new_state, expected_version):
        self._check_id(order_id)
        if type(expected_version) is not int:
            raise TypeError("expected_version must be an int")
        entry = self._orders[order_id]
        if expected_version != entry[1]:
            raise VersionConflict("stale version " + str(expected_version) + ", current is " + str(entry[1]))
        if new_state not in ALLOWED[entry[0]]:
            raise ValueError("illegal move " + entry[0] + " -> " + str(new_state))
        entry[0] = new_state
        entry[1] += 1
        return entry[1]''',
    explanation=r'''Two requests that both read version 2 and both try to refund are the classic double-refund bug. **Optimistic concurrency** fixes it without a lock: every write says "I am changing version N", and the store accepts it only if N is still current. The first writer moves the order to version 3, so the second one holds a stale number and gets `VersionConflict`. The loser must re-read and decide again, and after a re-read the move is illegal (`REFUNDED` is terminal), which is exactly what should happen.

The order of the two checks is a design choice worth stating out loud: the version check comes first, so a stale caller is always told "you are out of date" rather than being given a reason that was true for a state it never saw.''',
    hints=[
        r'''Store `[state, version]` per order and compare the version before looking at the table.''',
        r'''Change the entry only after both checks have passed.''',
        r'''`bool` is a subclass of `int`: use `type(x) is not int` for the version check.''',
    ],
),
P(
    slug='order38-event-sequencer', title='Order Events: Release Webhooks in Sequence Order', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Buffer events that arrive early, ignore ones that arrive twice, and release every event that is ready in order.',
    related=[
        {'slug': 'order38-transition-table', 'why': 'The state machine these events drive.'},
        {'slug': 'dedupe-events-in-window', 'why': 'Another small exercise on repeated events.'},
    ],
    statement=r'''Write `Sequencer`: the guard that sits in front of an order and hands events on **in sequence order**, even when a webhook provider delivers them out of order or twice.

Events carry a sequence number starting at `1`.

- `accept(seq, payload)` returns a list of payloads that are now ready, in order.
  - If `seq` is the next one expected, that payload is released, and so is every directly following payload that was already waiting.
  - If `seq` is ahead of the next one expected, the payload waits and the result is `[]`.
  - If `seq` was already released, or is already waiting, the call changes nothing and returns `[]` (a duplicate; the **first** payload for a number is kept).
- `next_seq` is the number of the next event the sequencer expects (starts at `1`).
- `waiting` is how many payloads are buffered.
- `seq` must be an `int` of at least `1` (not a `bool`); otherwise `TypeError` for a wrong type and `ValueError` for a number below `1`.

**Example**

```python
s = Sequencer()
s.accept(2, "ship")     # []
s.accept(1, "pay")      # ['pay', 'ship']
s.accept(2, "ship")     # []  (duplicate)
```''',
    starter=r'''class Sequencer:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

s = Sequencer()
assert s.next_seq == 1 and s.waiting == 0
assert s.accept(1, "a") == ["a"] and s.next_seq == 2
assert s.accept(2, "b") == ["b"] and s.next_seq == 3
assert s.accept(2, "again") == [] and s.accept(1, "again") == [] and s.next_seq == 3 and s.waiting == 0
assert s.accept(5, "e") == [] and s.next_seq == 3 and s.waiting == 1
assert s.accept(4, "d") == [] and s.waiting == 2
assert s.accept(5, "other") == [] and s.waiting == 2
assert s.accept(3, "c") == ["c", "d", "e"] and s.next_seq == 6 and s.waiting == 0
assert s.accept(5, "e") == [] and s.accept(6, "f") == ["f"]
t = Sequencer()
assert t.accept(3, "c") == [] and t.accept(2, "b") == [] and t.waiting == 2 and t.next_seq == 1
assert t.accept(1, "a") == ["a", "b", "c"] and t.waiting == 0 and t.next_seq == 4
u = Sequencer()
assert u.accept(2, "first") == [] and u.accept(2, "second") == []
assert u.accept(1, "x") == ["x", "first"]
v = Sequencer()
assert v.accept(1, None) == [None] and v.accept(3, None) == [] and v.waiting == 1
assert v.accept(2, "b") == ["b", None] and v.next_seq == 4
w = Sequencer()
assert w.accept(10, "j") == [] and w.accept(1, "a") == ["a"] and w.next_seq == 2 and w.waiting == 1
two = Sequencer()
assert two.accept(2, "x") == [] and Sequencer().waiting == 0
for bad in ("1", 1.0, None, True, False, [1]):
    assert raises(TypeError, Sequencer().accept, bad, "p"), bad
for bad in (0, -1, -100):
    assert raises(ValueError, Sequencer().accept, bad, "p"), bad
e = Sequencer()
raises(TypeError, e.accept, "x", "p")
raises(ValueError, e.accept, 0, "p")
assert e.next_seq == 1 and e.waiting == 0 and e.accept(1, "ok") == ["ok"]''',
    solution=r'''class Sequencer:
    def __init__(self):
        self.next_seq = 1
        self._waiting = {}

    @property
    def waiting(self):
        return len(self._waiting)

    def accept(self, seq, payload):
        if type(seq) is not int:
            raise TypeError("seq must be an int")
        if seq < 1:
            raise ValueError("seq must be at least 1")
        if seq < self.next_seq or seq in self._waiting:
            return []
        self._waiting[seq] = payload
        ready = []
        while self.next_seq in self._waiting:
            ready.append(self._waiting.pop(self.next_seq))
            self.next_seq += 1
        return ready''',
    explanation=r'''Webhooks give you at-least-once delivery with no promise about order, so a state machine behind them needs a small guard in front. The guard has only a counter (`next_seq`) and a dict of early arrivals. Anything below the counter was already released and is a duplicate; anything already waiting is a duplicate too, and keeping the **first** copy makes the result independent of how many times a provider retries.

When the awaited number finally arrives the loop drains the buffer for as long as the next number is present, so a late `1` can release `1, 2, 3` in one call. The payload `None` is a legal payload: the code tests the **keys**, never the values.''',
    hints=[
        r'''Keep `next_seq` and a dict `{seq: payload}` of early arrivals.''',
        r'''After storing the new payload, loop while `next_seq` is a key of the dict.''',
        r'''Test dictionary keys, not values, so a payload of `None` still counts as waiting.''',
    ],
),
]
