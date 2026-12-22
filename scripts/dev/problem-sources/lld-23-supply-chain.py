# LLD 23 (Capstone 2: supply chain): three problems. A stock item with an append-only ledger; all-or-nothing multi-warehouse placement; a shipment state machine.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-23-supply-chain.py
L = 'lld/23-supply-chain-platform/README.md'

PROBLEMS = [
P(
    slug='stock-ledger-item', title='Stock Item: Deltas, Reservations and an Audit Ledger', topic='python-fundamentals', difficulty='intermediate', module=L,
    description='One (warehouse, SKU) item keeps on_hand and reserved, changes only by signed deltas, and can replay its balance from an append-only ledger.',
    related=[
        {'slug': 'warehouse-reserve-all', 'why': 'Reserves several items together with rollback, built on this item.'},
        {'slug': 'lld-inventory-reservations', 'why': 'Reservations held per order.'},
    ],
    statement=r'''Stock must never be written as an absolute value (two writers lose updates); it changes by **deltas**, each recorded in an **append-only ledger**. Write `InventoryItem(sku, on_hand=0)`.

State: `on_hand` (physical units), `reserved` (held for orders), and `available = on_hand - reserved`. The invariant is `0 <= reserved <= on_hand`.

- `sku` is a non-empty `str`; `on_hand` an `int` of at least `0` (a `bool` is not an `int`), else `ValueError`. A starting `on_hand > 0` writes one ledger entry `("OPENING", on_hand)`; `0` writes none.
- `receive(qty)`: `on_hand += qty`; ledger `("RECEIPT", qty)`.
- `try_reserve(qty)`: if `available < qty` return `False` and change **nothing** (no ledger entry); otherwise `reserved += qty`, ledger `("RESERVE", qty)`, return `True`.
- `release(qty)`: `reserved -= qty`, ledger `("RELEASE", qty)`. Releasing more than is reserved raises `ValueError("release more than reserved")` and changes nothing.
- `dispatch(qty)`: ships reserved stock out the door: `on_hand -= qty` **and** `reserved -= qty`, ledger `("DISPATCH", qty)`. More than reserved raises `ValueError("dispatch more than reserved")`, changing nothing.
- `adjust(delta)`: a stock-count correction by a non-zero `int` (may be negative); `on_hand + delta` must stay at least `reserved`, else `ValueError("adjustment below reserved")` and nothing changes. Ledger `("ADJUSTMENT", delta)`.
- `qty` for `receive`, `try_reserve`, `release` and `dispatch` must be an `int` of at least `1` (not a `bool`), else `ValueError` and nothing changes.
- Properties `on_hand`, `reserved`, `available`; `ledger` returns a **new list** of the `(kind, number)` tuples, oldest first.
- `replay()` recomputes `(on_hand, reserved)` **from the ledger alone**: `OPENING`, `RECEIPT` and `ADJUSTMENT` change `on_hand`; `RESERVE` and `RELEASE` change `reserved`; `DISPATCH` lowers both. It must always equal `(on_hand, reserved)`.

**Example**

```python
i = InventoryItem("TV", 10)
i.try_reserve(4), i.dispatch(1), i.replay()      # (True, None, (9, 3))
```''',
    starter=r'''class InventoryItem:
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
    i = InventoryItem("TV", 10)
    assert (i.on_hand, i.reserved, i.available) == (10, 0, 10) and i.ledger == [("OPENING", 10)]
    assert InventoryItem("x").ledger == [] and InventoryItem("x").available == 0
    assert i.try_reserve(4) is True and (i.on_hand, i.reserved, i.available) == (10, 4, 6)
    assert i.try_reserve(6) is True and i.available == 0
    assert i.try_reserve(1) is False and i.reserved == 10 and i.ledger[-1] == ("RESERVE", 6)
    assert i.release(3) is None and (i.reserved, i.available) == (7, 3)
    assert i.dispatch(2) is None and (i.on_hand, i.reserved, i.available) == (8, 5, 3)
    assert i.receive(5) is None and (i.on_hand, i.available) == (13, 8)
    assert i.ledger == [("OPENING", 10), ("RESERVE", 4), ("RESERVE", 6), ("RELEASE", 3), ("DISPATCH", 2), ("RECEIPT", 5)]
    return True

def part2():
    i = InventoryItem("TV", 5)
    assert i.try_reserve(5) is True and i.try_reserve(1) is False
    assert raises(ValueError, i.adjust, -1) and i.on_hand == 5
    assert i.release(5) is None and i.reserved == 0 and i.try_reserve(5) is True and i.dispatch(5) is None and (i.on_hand, i.reserved) == (0, 0)
    assert i.adjust(2) is None and i.on_hand == 2 and i.try_reserve(2)
    assert (i.on_hand, i.reserved, i.available) == (2, 2, 0)
    return True

def part3():
    i = InventoryItem("TV", 10)
    i.try_reserve(6)
    assert raises(ValueError, i.adjust, -5) and i.on_hand == 10
    assert i.adjust(-4) is None and (i.on_hand, i.reserved, i.available) == (6, 6, 0)
    assert i.adjust(3) is None and i.on_hand == 9
    assert i.ledger[-2:] == [("ADJUSTMENT", -4), ("ADJUSTMENT", 3)]
    assert raises(ValueError, i.release, 7) and i.reserved == 6
    assert raises(ValueError, i.dispatch, 7) and (i.on_hand, i.reserved) == (9, 6)
    assert i.dispatch(6) is None and (i.on_hand, i.reserved) == (3, 0)
    assert raises(ValueError, i.dispatch, 1) and raises(ValueError, i.release, 1)
    return True

def part4():
    i = InventoryItem("TV", 3)
    before = list(i.ledger)
    for call, arg in ((i.receive, 0), (i.receive, -1), (i.receive, True), (i.receive, 1.5), (i.receive, "2"), (i.try_reserve, 0), (i.try_reserve, True),
                      (i.try_reserve, 1.0), (i.release, 0), (i.release, True), (i.dispatch, 0), (i.dispatch, True), (i.adjust, 0), (i.adjust, True), (i.adjust, 1.5)):
        assert raises(ValueError, call, arg), (call.__name__, arg)
    assert i.ledger == before and (i.on_hand, i.reserved) == (3, 0)
    for args in (("", 1), (None, 1), (5, 1), ("a", -1), ("a", True), ("a", 1.5), ("a", "3")):
        assert raises(ValueError, InventoryItem, *args), args
    ledger = i.ledger
    ledger.append(("HACK", 99))
    assert i.ledger == before
    return True

def part5():
    i = InventoryItem("TV", 4)
    steps = [(i.try_reserve, 3), (i.receive, 10), (i.release, 1), (i.try_reserve, 5), (i.dispatch, 4), (i.adjust, -2), (i.try_reserve, 99), (i.adjust, 7), (i.dispatch, 1)]
    for call, arg in steps:
        call(arg)
        assert i.replay() == (i.on_hand, i.reserved) and 0 <= i.reserved <= i.on_hand
    assert i.replay() == (14, 2) and (i.on_hand, i.reserved) == (14, 2)
    assert InventoryItem("n").replay() == (0, 0) and InventoryItem("n", 7).replay() == (7, 0)
    assert isinstance(i.replay(), tuple)
    return True

assert part1()
assert part2()
assert part3()
assert part4()
assert part5()''',
    solution=r'''def _qty(x):
    return type(x) is int and x >= 1


class InventoryItem:
    def __init__(self, sku, on_hand=0):
        if type(sku) is not str or sku == "" or type(on_hand) is not int or on_hand < 0:
            raise ValueError("bad sku or opening stock")
        self.sku = sku
        self._on_hand = on_hand
        self._reserved = 0
        self._ledger = [("OPENING", on_hand)] if on_hand else []

    @property
    def on_hand(self):
        return self._on_hand

    @property
    def reserved(self):
        return self._reserved

    @property
    def available(self):
        return self._on_hand - self._reserved

    @property
    def ledger(self):
        return list(self._ledger)

    def _check(self, qty):
        if not _qty(qty):
            raise ValueError("qty must be a positive int")

    def receive(self, qty):
        self._check(qty)
        self._on_hand += qty
        self._ledger.append(("RECEIPT", qty))

    def try_reserve(self, qty):
        self._check(qty)
        if self.available < qty:
            return False
        self._reserved += qty
        self._ledger.append(("RESERVE", qty))
        return True

    def release(self, qty):
        self._check(qty)
        if qty > self._reserved:
            raise ValueError("release more than reserved")
        self._reserved -= qty
        self._ledger.append(("RELEASE", qty))

    def dispatch(self, qty):
        self._check(qty)
        if qty > self._reserved:
            raise ValueError("dispatch more than reserved")
        self._on_hand -= qty
        self._reserved -= qty
        self._ledger.append(("DISPATCH", qty))

    def adjust(self, delta):
        if type(delta) is not int or delta == 0:
            raise ValueError("delta must be a non-zero int")
        if self._on_hand + delta < self._reserved:
            raise ValueError("adjustment below reserved")
        self._on_hand += delta
        self._ledger.append(("ADJUSTMENT", delta))

    def replay(self):
        on_hand = reserved = 0
        for kind, n in self._ledger:
            if kind in ("OPENING", "RECEIPT", "ADJUSTMENT"):
                on_hand += n
            elif kind == "RESERVE":
                reserved += n
            elif kind == "RELEASE":
                reserved -= n
            elif kind == "DISPATCH":
                on_hand -= n
                reserved -= n
        return (on_hand, reserved)''',
    explanation=r'''The item is the smallest unit that owns an invariant (`0 <= reserved <= on_hand`), so every method either keeps it true or refuses and changes nothing. The key habit is **deltas, never absolute writes**: `receive(5)` and `try_reserve(3)` are commutative, relative changes, so two writers cannot overwrite each other's work the way `on_hand = 5010` against `on_hand = 9` can. In a threaded service each method body runs under this item's lock (or as one atomic SQL `UPDATE ... SET on_hand = on_hand + :d`).

The **ledger** is append-only and the balance can be **replayed** from it, which is what makes drift detectable: if `replay()` ever disagrees with the cached `(on_hand, reserved)`, something wrote around the rules. Notice the small decisions that are tested: a failed `try_reserve` writes no entry, `dispatch` lowers both numbers (the units leave the building), a stock-count `adjust` may not drop below what is already promised to customers, validation happens before any change, and `ledger` hands out a copy so a caller cannot rewrite history.''',
    hints=[
        r'''Validate first, change second, append to the ledger last; a refused call must leave both the numbers and the ledger untouched.''',
        r'''`replay()` walks the ledger: `OPENING/RECEIPT/ADJUSTMENT` add to `on_hand`, `RESERVE/RELEASE` move `reserved`, `DISPATCH` lowers both.''',
    ],
),
P(
    slug='warehouse-reserve-all', title='Fulfilment: All-or-Nothing Placement Across Warehouses', topic='python-fundamentals', difficulty='advanced', module=L,
    description='Choose a warehouse with a selector strategy, reserve every line or roll back cleanly, and make a retried order idempotent.',
    related=[
        {'slug': 'stock-ledger-item', 'why': 'The per-item invariant each warehouse relies on.'},
        {'slug': 'all-or-nothing-seat-claim', 'why': 'The same all-or-nothing idea for cinema seats.'},
        {'slug': 'shipment-state-machine', 'why': 'What happens to an order after it is placed.'},
    ],
    statement=r'''Write `Fulfilment(warehouses)`. `warehouses` maps a name to `(distance_km, stock)` where `stock` is a dict `sku -> units on hand`, for example `{"east": (10, {"tv": 5, "cable": 20}), "west": (40, {"tv": 50})}`. It must be a non-empty `dict`; names are non-empty `str`; `distance_km` an `int` of at least `0`; `stock` a dict of non-empty `str` to `int` of at least `0` (a `bool` is not an `int`), else `ValueError`. Keep your own copy.

Each warehouse has `reserved` units per SKU; **available = on hand - reserved**.

- `available(warehouse, sku)`: the available units; an unknown warehouse or SKU raises `ValueError`.
- `receive(warehouse, sku, qty)`: add `qty` (an `int` of at least `1`) to on-hand stock; creates the SKU if new.
- `place(order_id, lines, selector="nearest")`:
  - `order_id` is a non-empty `str`; `lines` a non-empty `dict` of `sku -> qty` (non-empty `str` to `int` of at least `1`); `selector` is `"nearest"` or `"most_stock"`. Otherwise `ValueError`.
  - **Idempotent:** if `order_id` was already **placed successfully**, return the same warehouse name and change **nothing**.
  - Order the candidates: `"nearest"` by `(distance_km, name)`; `"most_stock"` by **total available units** (all SKUs) descending, ties by name.
  - Try each candidate in order. A candidate can serve the order only if it can reserve **every** line (a SKU it does not stock counts as 0 available). It reserves line by line and, if a later line fails, **rolls back** the earlier ones, so a failed attempt leaves **no** reservation behind.
  - On the first candidate that succeeds, remember the order and return that warehouse's name. If none succeeds return `None` (the order is **not** remembered, so it can be retried).
- `cancel(order_id)`: release everything that order reserved and return `True`; `False` if the order is unknown or already cancelled. After a cancel the same `order_id` may be placed again.''',
    starter=r'''class Fulfilment:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def make():
    return Fulfilment({"east": (10, {"tv": 5, "cable": 20}), "west": (40, {"tv": 50, "cable": 100, "mouse": 9}), "north": (25, {"tv": 3})})

def part1():
    f = make()
    assert f.available("east", "tv") == 5 and f.available("west", "mouse") == 9
    assert f.place("o1", {"tv": 2, "cable": 4}) == "east"
    assert (f.available("east", "tv"), f.available("east", "cable")) == (3, 16)
    assert f.place("o2", {"tv": 4}) == "west"
    return True

def part2():
    f = make()
    assert f.place("o1", {"tv": 2, "mouse": 1}) == "west"
    assert f.available("east", "tv") == 5 and f.available("east", "cable") == 20      # east was tried first and rolled back
    assert f.available("west", "tv") == 48 and f.available("west", "mouse") == 8
    assert f.place("o2", {"tv": 5, "cable": 20}) == "east"
    assert f.available("east", "tv") == 0 and f.available("east", "cable") == 0
    assert f.place("o3", {"tv": 1}) == "north"
    assert f.available("north", "tv") == 2
    return True

def part3():
    f = make()
    assert f.place("o1", {"tv": 3, "cable": 10}) == "east"
    again = f.place("o1", {"tv": 3, "cable": 10})
    assert again == "east" and f.available("east", "tv") == 2 and f.available("east", "cable") == 10
    assert f.place("o1", {"tv": 1}) == "east" and f.available("east", "tv") == 2
    assert f.cancel("o1") is True and f.available("east", "tv") == 5 and f.available("east", "cable") == 20
    mine = {"tv": 2}
    assert f.place("o9", mine) == "east"
    mine["tv"] = 99
    assert f.cancel("o9") is True and f.available("east", "tv") == 5
    assert f.cancel("o1") is False and f.cancel("nope") is False
    assert f.available("east", "tv") == 5
    assert f.place("o1", {"tv": 1}) == "east" and f.available("east", "tv") == 4
    return True

def part4():
    f = make()
    assert f.place("big", {"tv": 60}) is None
    assert (f.available("east", "tv"), f.available("west", "tv"), f.available("north", "tv")) == (5, 50, 3)
    assert f.place("mix", {"tv": 1, "mouse": 10}) is None and f.available("west", "tv") == 50 and f.available("west", "mouse") == 9
    assert f.place("ghost", {"widget": 1}) is None
    f.receive("east", "widget", 4)
    assert f.available("east", "widget") == 4 and f.place("ghost", {"widget": 1}) == "east"
    f2 = make()
    f2.receive("north", "tv", 1)
    assert f2.available("north", "tv") == 4
    assert f2.place("o", {"tv": 60}) is None
    f2.receive("west", "tv", 20)
    assert f2.place("o", {"tv": 60}) == "west" and f2.available("west", "tv") == 10
    return True

def part5():
    f = make()
    assert f.place("a", {"tv": 1}, "most_stock") == "west"
    assert f.place("b", {"tv": 1}, "most_stock") == "west"
    g = Fulfilment({"b": (5, {"x": 10}), "a": (9, {"x": 10})})
    assert g.place("1", {"x": 1}, "most_stock") == "a" and g.place("2", {"x": 1}, "most_stock") == "b"
    assert g.place("3", {"x": 1}, "nearest") == "b" and g.place("4", {"x": 1}, "nearest") == "b"
    h = Fulfilment({"near": (1, {"x": 1}), "far": (2, {"x": 1, "y": 100})})
    assert h.place("1", {"x": 1}, "most_stock") == "far"
    t = Fulfilment({"b": (7, {"x": 5}), "a": (7, {"x": 5})})
    assert t.place("1", {"x": 1}) == "a" and t.place("2", {"x": 1}, "nearest") == "a" and t.place("3", {"x": 1}, "most_stock") == "b"
    return True

def part6():
    f = make()
    for args in (("", {"tv": 1}), (None, {"tv": 1}), ("o", {}), ("o", None), ("o", {"tv": 0}), ("o", {"tv": -1}), ("o", {"tv": True}),
                 ("o", {"tv": 1.5}), ("o", {"": 1}), ("o", {1: 1}), ("o", [("tv", 1)])):
        assert raises(ValueError, f.place, *args), args
    assert raises(ValueError, f.place, "o", {"tv": 1}, "cheapest") and raises(ValueError, f.place, "o", {"tv": 1}, None)
    assert f.available("east", "tv") == 5
    assert raises(ValueError, f.available, "nowhere", "tv") and raises(ValueError, f.available, "east", "nothing")
    assert raises(ValueError, f.receive, "nowhere", "tv", 1) and raises(ValueError, f.receive, "east", "tv", 0) and raises(ValueError, f.receive, "east", "tv", True)
    assert raises(ValueError, f.receive, "east", "tv", 1.5) and raises(ValueError, f.receive, "east", "", 1)
    for bad in ({}, None, [("a", (1, {}))], {"": (1, {})}, {"a": (1,)}, {"a": [1, {}]}, {"a": (-1, {})}, {"a": (True, {})}, {"a": (1, [])},
                {"a": (1, {"x": -1})}, {"a": (1, {"x": True})}, {"a": (1, {"": 1})}, {"a": (1.5, {})}):
        assert raises(ValueError, Fulfilment, bad), bad
    stock = {"x": 3}
    wh = {"a": (1, stock)}
    g = Fulfilment(wh)
    stock["x"] = 99
    wh["b"] = (1, {"x": 1})
    assert g.available("a", "x") == 3 and raises(ValueError, g.available, "b", "x")
    return True

assert part1()
assert part2()
assert part3()
assert part4()
assert part5()
assert part6()''',
    solution=r'''def _units(x, low):
    return type(x) is int and x >= low


class Fulfilment:
    def __init__(self, warehouses):
        if type(warehouses) is not dict or not warehouses:
            raise ValueError("warehouses must be a non-empty dict")
        self._distance, self._stock, self._reserved = {}, {}, {}
        for name, spec in warehouses.items():
            if type(name) is not str or name == "" or type(spec) is not tuple or len(spec) != 2:
                raise ValueError("bad warehouse")
            distance, stock = spec
            if not _units(distance, 0) or type(stock) is not dict:
                raise ValueError("bad warehouse")
            for sku, units in stock.items():
                if type(sku) is not str or sku == "" or not _units(units, 0):
                    raise ValueError("bad stock")
            self._distance[name] = distance
            self._stock[name] = dict(stock)
            self._reserved[name] = {}
        self._orders = {}

    def available(self, warehouse, sku):
        if warehouse not in self._stock or sku not in self._stock[warehouse]:
            raise ValueError("unknown warehouse or sku")
        return self._stock[warehouse][sku] - self._reserved[warehouse].get(sku, 0)

    def receive(self, warehouse, sku, qty):
        if warehouse not in self._stock or type(sku) is not str or sku == "" or not _units(qty, 1):
            raise ValueError("bad receipt")
        self._stock[warehouse][sku] = self._stock[warehouse].get(sku, 0) + qty

    def _free(self, warehouse, sku):
        return self._stock[warehouse].get(sku, 0) - self._reserved[warehouse].get(sku, 0)

    def _try_reserve_all(self, warehouse, lines):
        done = []
        for sku, qty in lines.items():
            if self._free(warehouse, sku) < qty:
                for d_sku, d_qty in done:
                    self._reserved[warehouse][d_sku] -= d_qty
                return False
            self._reserved[warehouse][sku] = self._reserved[warehouse].get(sku, 0) + qty
            done.append((sku, qty))
        return True

    def place(self, order_id, lines, selector="nearest"):
        if type(order_id) is not str or order_id == "" or type(lines) is not dict or not lines:
            raise ValueError("bad order")
        for sku, qty in lines.items():
            if type(sku) is not str or sku == "" or not _units(qty, 1):
                raise ValueError("bad line")
        if selector not in ("nearest", "most_stock"):
            raise ValueError("unknown selector")
        if order_id in self._orders:
            return self._orders[order_id][0]
        if selector == "nearest":
            ranked = sorted(self._stock, key=lambda n: (self._distance[n], n))
        else:
            ranked = sorted(self._stock, key=lambda n: (-sum(self._free(n, s) for s in self._stock[n]), n))
        for name in ranked:
            if self._try_reserve_all(name, lines):
                self._orders[order_id] = (name, dict(lines))
                return name
        return None

    def cancel(self, order_id):
        if order_id not in self._orders:
            return False
        name, lines = self._orders.pop(order_id)
        for sku, qty in lines.items():
            self._reserved[name][sku] -= qty
        return True''',
    explanation=r'''Three ideas carry this problem. First, the **selector is a Strategy**: the placement loop never mentions distance or stock; it only walks a ranked list of candidates, so a split-shipment planner would be a new ranking, not a new `if`. Second, reservation is **all-or-nothing per warehouse**: lines are reserved one at a time and remembered, and the first line that cannot be served triggers an undo of the earlier ones, so a failed attempt leaves no phantom reservation (the test checks that the nearest warehouse is back to its full stock after the order lands elsewhere). In a database the same thing is one transaction.

Third, **idempotency** is deliberate and asymmetric: a placed order is remembered, so a retry returns the same warehouse and reserves nothing twice; a rejected order is not remembered, because after a restock the same request can legitimately succeed. `cancel` is the matching undo and is itself safe to repeat. The `"most_stock"` ranking is computed from currently **available** units, and ties on every ranking fall back to the warehouse name so the answer is deterministic.''',
    hints=[
        r'''Keep `stock[w][sku]` and `reserved[w][sku]`; the free amount of a SKU a warehouse does not stock is `0`.''',
        r'''Write `_try_reserve_all(warehouse, lines)`: reserve line by line, remember what you reserved, and on the first failure subtract it again before returning `False`.''',
    ],
),
P(
    slug='shipment-state-machine', title='Shipment State Machine: Idempotent Events, Rejected Jumps', topic='python-fundamentals', difficulty='intermediate', module=L,
    description='A shipment moves only along legal edges; repeating the current status is a no-op, illegal jumps are rejected, and a batch of carrier events is replayed safely.',
    related=[
        {'slug': 'rich-order-lifecycle', 'why': 'An entity that owns its transitions.'},
        {'slug': 'warehouse-reserve-all', 'why': 'The placement that creates the shipment.'},
        {'slug': 'lld-order-state-machine', 'why': 'Another transition table.'},
    ],
    statement=r'''Carrier events arrive late, twice, and out of order. Model the shipment as an explicit **state machine** with a transition table. `IllegalTransition(Exception)` is **provided** in the starter code.

Statuses and the **only** allowed moves:

```
CREATED          -> MANIFESTED, CANCELLED
MANIFESTED       -> IN_TRANSIT, CANCELLED
IN_TRANSIT       -> OUT_FOR_DELIVERY, EXCEPTION
OUT_FOR_DELIVERY -> DELIVERED, EXCEPTION
EXCEPTION        -> IN_TRANSIT, CANCELLED
DELIVERED        (terminal)
CANCELLED        (terminal)
```

Write `Shipment(tracking)`:

- `tracking` is a non-empty `str`, else `ValueError`. It starts `CREATED`.
- `status`: the current status string. `history`: a **new list** of every status visited, in order, starting with `"CREATED"`. `is_terminal`: `True` in `DELIVERED` or `CANCELLED`.
- `advance(to)`: `to` must be one of the seven status names (else `ValueError`).
  - If `to` equals the **current** status: it is a **duplicate**, return `False` and change nothing (the history gets no new entry).
  - If the move is allowed: change status, append to the history, return `True`.
  - Otherwise raise `IllegalTransition("illegal transition A -> B")` (with the real names) and change nothing.
- `apply_events(events)`: apply a list of status names in order and return a list of results, one per event, **never raising** for an illegal jump: `"ok"` when it moved, `"duplicate"` when it repeated the current status, `"rejected"` when it was illegal. An unknown status name or a non-list still raises `ValueError` (and nothing is applied before the check).''',
    starter=r'''class IllegalTransition(Exception):
    pass


class Shipment:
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
    s = Shipment("TRK-1")
    assert s.status == "CREATED" and s.history == ["CREATED"] and s.is_terminal is False
    for step in ("MANIFESTED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED"):
        assert s.advance(step) is True and s.status == step
    assert s.history == ["CREATED", "MANIFESTED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED"]
    assert s.is_terminal is True
    return True

def part2():
    n = Shipment("N")
    for target in ("IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "EXCEPTION"):
        assert raises(IllegalTransition, n.advance, target), target
    assert n.status == "CREATED" and n.history == ["CREATED"]
    s = Shipment("T")
    assert s.advance("MANIFESTED") is True
    assert s.advance("MANIFESTED") is False and s.advance("MANIFESTED") is False
    assert s.history == ["CREATED", "MANIFESTED"]
    assert raises(IllegalTransition, s.advance, "DELIVERED")
    assert s.status == "MANIFESTED" and s.history == ["CREATED", "MANIFESTED"]
    assert raises(IllegalTransition, s.advance, "CREATED")
    try:
        s.advance("DELIVERED")
    except IllegalTransition as error:
        assert str(error) == "illegal transition MANIFESTED -> DELIVERED"
    assert raises(IllegalTransition, s.advance, "OUT_FOR_DELIVERY") and raises(IllegalTransition, s.advance, "EXCEPTION")
    return True

def part3():
    s = Shipment("T")
    for step in ("MANIFESTED", "IN_TRANSIT", "EXCEPTION"):
        s.advance(step)
    assert s.status == "EXCEPTION" and s.is_terminal is False
    assert raises(IllegalTransition, s.advance, "DELIVERED") and raises(IllegalTransition, s.advance, "OUT_FOR_DELIVERY")
    assert s.advance("IN_TRANSIT") is True and s.advance("OUT_FOR_DELIVERY") is True and s.advance("EXCEPTION") is True
    assert s.advance("CANCELLED") is True and s.is_terminal is True
    assert s.history == ["CREATED", "MANIFESTED", "IN_TRANSIT", "EXCEPTION", "IN_TRANSIT", "OUT_FOR_DELIVERY", "EXCEPTION", "CANCELLED"]
    c = Shipment("C")
    assert c.advance("CANCELLED") is True and c.is_terminal and raises(IllegalTransition, c.advance, "MANIFESTED")
    m = Shipment("M")
    m.advance("MANIFESTED")
    assert m.advance("CANCELLED") is True
    t = Shipment("T")
    for step in ("MANIFESTED", "IN_TRANSIT"):
        t.advance(step)
    assert raises(IllegalTransition, t.advance, "CANCELLED") and raises(IllegalTransition, t.advance, "MANIFESTED") and raises(IllegalTransition, t.advance, "DELIVERED")
    assert t.advance("EXCEPTION") is True
    return True

def part4():
    d = Shipment("D")
    for step in ("MANIFESTED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED"):
        d.advance(step)
    for target in ("CREATED", "MANIFESTED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "EXCEPTION", "CANCELLED"):
        assert raises(IllegalTransition, d.advance, target), target
    assert d.advance("DELIVERED") is False
    o = Shipment("O")
    for step in ("MANIFESTED", "IN_TRANSIT", "OUT_FOR_DELIVERY"):
        o.advance(step)
    assert raises(IllegalTransition, o.advance, "IN_TRANSIT") and raises(IllegalTransition, o.advance, "CANCELLED")
    assert o.advance("EXCEPTION") is True
    return True

def part5():
    s = Shipment("E")
    out = s.apply_events(["MANIFESTED", "DELIVERED", "MANIFESTED", "IN_TRANSIT", "IN_TRANSIT", "OUT_FOR_DELIVERY", "MANIFESTED", "DELIVERED"])
    assert out == ["ok", "rejected", "duplicate", "ok", "duplicate", "ok", "rejected", "ok"]
    assert s.status == "DELIVERED" and s.history == ["CREATED", "MANIFESTED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED"]
    assert s.apply_events([]) == [] and s.apply_events(["DELIVERED", "CREATED"]) == ["duplicate", "rejected"]
    g = Shipment("G")
    assert raises(ValueError, g.apply_events, ["MANIFESTED", "TELEPORTED"]) and g.status == "CREATED"
    assert raises(ValueError, g.apply_events, "MANIFESTED") and raises(ValueError, g.apply_events, None) and raises(ValueError, g.apply_events, ("MANIFESTED",))
    assert raises(ValueError, g.advance, "TELEPORTED") and raises(ValueError, g.advance, None) and raises(ValueError, g.advance, "manifested")
    return True

def part6():
    for bad in ("", None, 5, ["T"]):
        assert raises(ValueError, Shipment, bad), bad
    s = Shipment("T")
    h = s.history
    h.append("HACK")
    assert s.history == ["CREATED"]
    assert raises(AttributeError, setattr, s, "status", "DELIVERED") and raises(AttributeError, setattr, s, "is_terminal", True)
    assert raises(AttributeError, setattr, s, "history", [])
    assert s.tracking == "T"
    return True

assert part1()
assert part2()
assert part3()
assert part4()
assert part5()
assert part6()''',
    solution=r'''class IllegalTransition(Exception):
    pass


_ALLOWED = {
    "CREATED": ("MANIFESTED", "CANCELLED"),
    "MANIFESTED": ("IN_TRANSIT", "CANCELLED"),
    "IN_TRANSIT": ("OUT_FOR_DELIVERY", "EXCEPTION"),
    "OUT_FOR_DELIVERY": ("DELIVERED", "EXCEPTION"),
    "EXCEPTION": ("IN_TRANSIT", "CANCELLED"),
    "DELIVERED": (),
    "CANCELLED": (),
}


class Shipment:
    def __init__(self, tracking):
        if type(tracking) is not str or tracking == "":
            raise ValueError("tracking must be a non-empty string")
        self.tracking = tracking
        self._status = "CREATED"
        self._history = ["CREATED"]

    @property
    def status(self):
        return self._status

    @property
    def history(self):
        return list(self._history)

    @property
    def is_terminal(self):
        return not _ALLOWED[self._status]

    def advance(self, to):
        if type(to) is not str or to not in _ALLOWED:
            raise ValueError("unknown status")
        if to == self._status:
            return False
        if to not in _ALLOWED[self._status]:
            raise IllegalTransition("illegal transition %s -> %s" % (self._status, to))
        self._status = to
        self._history.append(to)
        return True

    def apply_events(self, events):
        if type(events) is not list or any(type(e) is not str or e not in _ALLOWED for e in events):
            raise ValueError("events must be a list of known statuses")
        results = []
        for event in events:
            try:
                results.append("ok" if self.advance(event) else "duplicate")
            except IllegalTransition:
                results.append("rejected")
        return results''',
    explanation=r'''A status held as a free string lets any code overwrite it with anything; an explicit **transition table** makes the legal moves data that you can read, test and extend (a new carrier event is one new edge). `advance` has three outcomes that are easy to blur and are all tested: an **allowed** move changes the state and returns `True`; a **repeat of the current status** is a harmless duplicate and returns `False` without touching the history (carriers and brokers deliver at-least-once); an **illegal jump** raises and changes nothing, so a `DELIVERED` that arrives before `IN_TRANSIT` is rejected rather than silently overwriting the state.

`EXCEPTION` is deliberately not terminal (a damaged parcel can resume `IN_TRANSIT` or be cancelled), while `DELIVERED` and `CANCELLED` are. `apply_events` is the webhook handler's loop: it classifies each event as `ok`, `duplicate` or `rejected` and never lets one bad event abort the rest, but it validates the whole batch up front, so a typo in the last event cannot leave the first ones half-applied.''',
    hints=[
        r'''Hold the table as a dict of status to the tuple of allowed next statuses; a terminal status has an empty tuple.''',
        r'''In `advance`: unknown name raises `ValueError`; same status returns `False`; not in the table raises `IllegalTransition`; otherwise record and return `True`.''',
    ],
),
]
