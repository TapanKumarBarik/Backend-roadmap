# 23 · Capstone 2: Supply Chain & Multi-Warehouse Fulfilment

<!-- hero: lld -->
**Low-Level Design · Lecture 23 · 60 minutes** · Prerequisites: [07 · Structural Patterns](../07-structural-patterns/README.md), [08 · Behavioral Patterns I](../08-behavioral-patterns-i/README.md), [10 · Concurrency-Safe Design](../10-concurrency-safe-design/README.md) and [22 · Capstone: Hotel Reservation](../22-capstone-project/README.md).

> [!sixty]
> 1. **Never write a `SupplyChainManager`.** Split into Inventory, Procurement, Fulfilment and Logistics; each owns its state and one invariant, and the fulfilment service only coordinates.
> 2. **Guard stock per (warehouse, SKU)** with `0 <= reserved <= on_hand`, and change it only by **deltas** recorded in an append-only ledger, never by absolute writes.
> 3. **Multi-line reservation is all-or-nothing:** reserve line by line, and roll back the earlier lines if a later one fails.
> 4. **The warehouse is chosen by a Strategy** (nearest first by default); split shipments are a later selector that returns a plan.
> 5. **A shipment is an explicit state machine:** a transition table, repeats are no-ops, out-of-order events are rejected, and every subsystem is idempotent.

## Roadmap

*"Design a system that receives purchase orders from suppliers, keeps stock across warehouses, fulfils customer orders from the best warehouse, and tracks shipments."* The signs of a multi-subsystem prompt: several aggregates with **different** invariants (stock, purchase order, order, shipment), different concurrency stories (many readers of stock, rare writers to a PO), and words like "best warehouse" (a Strategy) and "status" (a state machine). One class cannot hold this; four small subsystems and a thin coordinator can. You build each piece in a runnable step below, then see the full multi-language code with a 50-thread demo.

After this lecture you will be able to:

- split a platform into subsystems that each own one invariant
- change stock with deltas and audit it from a ledger
- reserve several lines all-or-nothing with rollback
- choose a warehouse with a swappable strategy
- model a shipment as a state machine and handle duplicate or out-of-order events
- name the multi-node and deadlock answers

> [!key] **Four subsystems, each owning one invariant; locks and deltas at the (warehouse, SKU) level.**

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** Sketch the four subsystems in [LLD Studio](/tools/lld-studio/), then run the full code below: 50 threads fight over 10 units and exactly 10 win, and a two-item order that cannot be fully reserved rolls back cleanly. PDF: use the [Complete Guide](/notes/lld-study-pack/lld-machine-coding-complete-guide.pdf).

## A puzzle: the 5,000 monitors that vanished

A receiving worker books a delivery of 5,000 monitors. At the same moment checkout sells one. Both read the stock first, then each writes **the new total**. What does the item show?

```python
on_hand = 10
receiver_read = on_hand                  # the receiving worker reads 10
checkout_read = on_hand                  # checkout reads 10 at the same moment
on_hand = receiver_read + 5000           # receiving writes 5010
on_hand = checkout_read - 1              # checkout writes 9, from its stale read
print(on_hand)
```

<details>
<summary>Answer</summary>

```text
9
```

The delivery vanished: the last writer overwrote the first with a number computed from a **stale read**. Writing stock as an absolute value is a lost-update bug waiting for peak traffic. The cure is to apply **relative deltas** (`on_hand += 5000`, `on_hand -= 1`) under a per-item lock (or an atomic SQL `UPDATE ... SET on_hand = on_hand + :d`) and to append every change to a ledger.

</details>

## When this shows up in an interview

| You ask | Typical answer | You write |
| :--- | :--- | :--- |
| "What does one order look like?" | Several lines (SKU, quantity) | Reserve all lines or none |
| "One warehouse or split across several?" | One warehouse first | Single-warehouse selector; split as an extension |
| "How is the warehouse chosen?" | Nearest with stock | `WarehouseSelector` (Strategy) |
| "Many threads? Many servers?" | Many threads, one service | A lock per (warehouse, SKU); say the database answer |
| "Returns, backorders, cross-docking?" | Not now | Out of scope; name the extension point |

```mermaid
flowchart TD
  PO["PurchaseOrder: ORDERED to RECEIVED"] -->|"receive(+n)"| I["InventoryItem: on_hand, reserved"]
  I --> L["StockLedger: append-only deltas"]
  F["FulfilmentService"] --> S["WarehouseSelector (Strategy)"]
  F -->|"reserve all or nothing"| I
  F -->|"create"| SH["Shipment state machine"]
```

| Subsystem | State it owns | Invariant | Concurrency boundary | Mechanism |
| :--- | :--- | :--- | :--- | :--- |
| **Inventory** | `on_hand`, `reserved` per `(warehouse, sku)` | `0 <= reserved <= on_hand` | The `(warehouse, sku)` pair | One lock per item, or an atomic SQL delta |
| **Procurement** | Purchase order status | Receive only once, never when cancelled | The PO aggregate | State guard, optimistic version |
| **Fulfilment** | Order status | Never reserve twice; all lines or none | The order | Idempotency key and rollback |
| **Logistics** | Shipment status | Only legal transitions | The tracking number | Transition table, idempotent events |

| Selector | Goal | Multi-item behaviour | Trade-off |
| :--- | :--- | :--- | :--- |
| **Nearest single warehouse** | Fast, cheap delivery | One warehouse must cover **all** lines | May reject orders a split could serve |
| **Most stock first** | Balance inventory | The same, picking the fullest | Longer transit |
| **Split shipment (fewest warehouses)** | Always fulfil | Partition the lines across warehouses | More parcels, higher cost |

Start with nearest-single and name split-shipment as the extension: that is the usual interview boundary. Subsystems talk through narrow methods (`receive`, `try_reserve`, `create_shipment`), never by reaching into each other's fields.

## Step 1: stock changes by deltas, with a ledger

### By hand

An item owns `on_hand`, `reserved` and the invariant `reserved <= on_hand`. Every change is a **signed delta** recorded in the ledger: `RECEIPT +5`, `RESERVE +3`, `DISPATCH 2` (units leave the building, so both numbers drop). A reservation that cannot be served returns `False` and writes nothing. The balance can be **replayed** from the ledger, so any drift is detectable.

### Step 1: an item with a ledger

```python
class InventoryItem:
    def __init__(self, sku, on_hand=0):
        self.sku, self.on_hand, self.reserved = sku, on_hand, 0
        self.ledger = [("OPENING", on_hand)] if on_hand else []

    @property
    def available(self):
        return self.on_hand - self.reserved

    def receive(self, qty):
        self.on_hand += qty
        self.ledger.append(("RECEIPT", qty))

    def try_reserve(self, qty):
        if self.available < qty:
            return False
        self.reserved += qty
        self.ledger.append(("RESERVE", qty))
        return True

    def dispatch(self, qty):
        self.on_hand -= qty
        self.reserved -= qty
        self.ledger.append(("DISPATCH", qty))

    def replay(self):
        on_hand = reserved = 0
        for kind, n in self.ledger:
            if kind in ("OPENING", "RECEIPT"):
                on_hand += n
            elif kind == "RESERVE":
                reserved += n
            elif kind == "DISPATCH":
                on_hand, reserved = on_hand - n, reserved - n
        return on_hand, reserved


tv = InventoryItem("tv", 10)
print(tv.try_reserve(4), tv.try_reserve(7), tv.available)
tv.dispatch(1)
tv.receive(5000)
print(tv.on_hand, tv.reserved, tv.replay() == (tv.on_hand, tv.reserved))
print(tv.ledger)
```

```text
True False 6
5009 3 True
[('OPENING', 10), ('RESERVE', 4), ('DISPATCH', 1), ('RECEIPT', 5000)]
```

The second reservation (7 against 6 available) was refused and left no trace in the ledger. After the dispatch and the delivery the cached numbers equal the replayed ones, which is the audit check. In a threaded service each method body runs under this item's lock. The editor problem adds validation, `release`, `adjust` and the refusal rules.

## Step 2: reserve several lines, all or nothing

### By hand

An order has lines. Reserve them one at a time and **remember what succeeded**; the first failure triggers an undo of the earlier lines, so no phantom reservation survives. Doing it in a transaction is the SQL version of the same idea.

### Step 1: reserve with rollback

```python
def try_reserve_all(stock, reserved, lines):
    done = []
    for sku, qty in lines.items():
        if stock.get(sku, 0) - reserved.get(sku, 0) < qty:
            for d_sku, d_qty in done:                       # all-or-nothing: undo what we did
                reserved[d_sku] -= d_qty
            return False
        reserved[sku] = reserved.get(sku, 0) + qty
        done.append((sku, qty))
    return True


stock = {"tv": 5, "cable": 2}
reserved = {}
print(try_reserve_all(stock, reserved, {"tv": 2, "cable": 5}), reserved)      # cable cannot be served
print(try_reserve_all(stock, reserved, {"tv": 2, "cable": 2}), reserved)
```

```text
False {'tv': 0}
True {'tv': 2, 'cable': 2}
```

The first order would have taken 2 TVs and then failed on the cables; without the rollback the 2 TVs would stay reserved for an order that does not exist. After the rollback `reserved` shows `0` for the TVs (nothing held), and the second order succeeds with exactly what it asked for.

## Step 3: the warehouse is a strategy

### By hand

`FulfilmentService` should not know why a warehouse is "best". Give it a ranking: **nearest** orders by distance (ties by name), **most stock** orders by free units descending. The service walks the ranked list and takes the first warehouse that can serve every line. A split-shipment planner later changes the contract from "ordered warehouses" to a plan; the placement loop is untouched.

### Step 1: rank, then try in order

```python
warehouses = {"east": (10, {"tv": 5}), "west": (40, {"tv": 50}), "north": (25, {"tv": 3})}


def ranked(selector):
    if selector == "nearest":
        return sorted(warehouses, key=lambda name: (warehouses[name][0], name))
    return sorted(warehouses, key=lambda name: (-sum(warehouses[name][1].values()), name))


def place(selector, tvs):
    for name in ranked(selector):
        if warehouses[name][1]["tv"] >= tvs:
            return name
    return None


print(ranked("nearest"), ranked("most_stock"))
print(place("nearest", 4), place("nearest", 6), place("most_stock", 4), place("nearest", 99))
```

```text
['east', 'north', 'west'] ['west', 'east', 'north']
east west west None
```

`east` is nearest and holds 5, so a 4-unit order lands there; a 6-unit order cannot be served by `east` (5) or `north` (3), so it falls through to `west`; and an order for 99 is served by nobody (`None`). Under `most_stock` the 4-unit order goes straight to `west`, the fullest. The service code is identical in both cases; only the ranking changed. The editor problem builds the complete `place` with rollback and idempotency.

## Step 4: a shipment is a state machine

### By hand

A status held as a string can be overwritten by anything. Hold the legal moves as a **table**: `CREATED` to `MANIFESTED`, then `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED`, with `EXCEPTION` reachable from transit and able to resume. Repeating the **current** status is a duplicate (carriers deliver at-least-once) and does nothing; a jump the table does not allow is rejected, not applied.

### Step 1: a transition table

```python
ALLOWED = {
    "CREATED": ("MANIFESTED",),
    "MANIFESTED": ("IN_TRANSIT",),
    "IN_TRANSIT": ("OUT_FOR_DELIVERY", "EXCEPTION"),
    "OUT_FOR_DELIVERY": ("DELIVERED", "EXCEPTION"),
    "EXCEPTION": ("IN_TRANSIT",),
    "DELIVERED": (),
}


def apply(status, events):
    results = []
    for event in events:
        if event == status:
            results.append("duplicate")
        elif event in ALLOWED[status]:
            status = event
            results.append("ok")
        else:
            results.append("rejected")
    return status, results


print(apply("CREATED", ["MANIFESTED", "DELIVERED", "IN_TRANSIT", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED"]))
```

```text
('DELIVERED', ['ok', 'rejected', 'ok', 'duplicate', 'ok', 'ok'])
```

`DELIVERED` arriving while the shipment was still `MANIFESTED` was **rejected**, not applied; the repeated `IN_TRANSIT` was a no-op; and the later, legal `DELIVERED` went through. For strict ordering, ask the carrier for a sequence number or timestamp. The editor problem adds `CANCELLED`, a history and an `apply_events` that never raises.

## Step 5: the full code

````carousel
```python
from __future__ import annotations

import threading
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from enum import Enum
from typing import Protocol


# ── Inventory subsystem ─────────────────────────────────────────────────
class InventoryItem:
    """One (warehouse, sku) pair. The lock guards on_hand and reserved together."""

    def __init__(self, sku: str, on_hand: int = 0) -> None:
        self.sku = sku
        self._on_hand = on_hand
        self._reserved = 0
        self._lock = threading.Lock()
        self.ledger: list[tuple[str, int]] = []   # append-only deltas

    @property
    def available(self) -> int:
        with self._lock:
            return self._on_hand - self._reserved

    def receive(self, qty: int) -> None:
        if qty <= 0:
            raise ValueError("qty must be positive")
        with self._lock:
            self._on_hand += qty                   # delta, never an absolute write
            self.ledger.append(("RECEIPT", qty))

    def try_reserve(self, qty: int) -> bool:
        with self._lock:
            if self._on_hand - self._reserved < qty:
                return False
            self._reserved += qty
            self.ledger.append(("RESERVE", qty))
            return True

    def release(self, qty: int) -> None:
        with self._lock:
            self._reserved -= qty
            self.ledger.append(("RELEASE", qty))


@dataclass(frozen=True)
class OrderLine:
    sku: str
    qty: int


class Warehouse:
    def __init__(self, name: str, distance_km: int) -> None:
        self.name, self.distance_km = name, distance_km
        self._items: dict[str, InventoryItem] = {}
        self._create_lock = threading.Lock()

    def item(self, sku: str) -> InventoryItem:
        with self._create_lock:                    # create-if-missing must be atomic
            return self._items.setdefault(sku, InventoryItem(sku))

    def total_available(self) -> int:
        with self._create_lock:
            items = list(self._items.values())
        return sum(i.available for i in items)

    def try_reserve_all(self, lines: list[OrderLine]) -> bool:
        done: list[OrderLine] = []
        for line in lines:
            if self.item(line.sku).try_reserve(line.qty):
                done.append(line)
            else:
                for d in done:                     # all-or-nothing: undo
                    self.item(d.sku).release(d.qty)
                return False
        return True


# ── Procurement subsystem ───────────────────────────────────────────────
class PurchaseOrder:
    def __init__(self, po_id: str, warehouse: Warehouse, lines: list[OrderLine]) -> None:
        self.po_id, self._warehouse, self._lines = po_id, warehouse, lines
        self.status = "ORDERED"
        self._lock = threading.Lock()

    def receive(self) -> None:
        with self._lock:
            if self.status == "RECEIVED":
                return                              # idempotent: second scan is a no-op
            if self.status != "ORDERED":
                raise ValueError(f"cannot receive a {self.status} PO")
            for line in self._lines:
                self._warehouse.item(line.sku).receive(line.qty)
            self.status = "RECEIVED"


# ── Logistics subsystem: explicit FSM ───────────────────────────────────
class ShipmentStatus(Enum):
    CREATED = "CREATED"
    MANIFESTED = "MANIFESTED"
    IN_TRANSIT = "IN_TRANSIT"
    OUT_FOR_DELIVERY = "OUT_FOR_DELIVERY"
    DELIVERED = "DELIVERED"
    EXCEPTION = "EXCEPTION"


S = ShipmentStatus
ALLOWED = {
    S.CREATED: {S.MANIFESTED},
    S.MANIFESTED: {S.IN_TRANSIT},
    S.IN_TRANSIT: {S.OUT_FOR_DELIVERY, S.EXCEPTION},
    S.EXCEPTION: {S.IN_TRANSIT},
    S.OUT_FOR_DELIVERY: {S.DELIVERED},
    S.DELIVERED: set(),
}


class Shipment:
    def __init__(self, tracking: str, order_id: str) -> None:
        self.tracking, self.order_id = tracking, order_id
        self.status = S.CREATED

    def advance(self, to: ShipmentStatus) -> None:
        if to == self.status:
            return                                  # idempotent carrier webhook
        if to not in ALLOWED[self.status]:
            raise ValueError(f"illegal transition {self.status.name} -> {to.name}")
        self.status = to


# ── Fulfilment subsystem: Strategy + coordination ───────────────────────
class WarehouseSelector(Protocol):
    def candidates(self, warehouses: list[Warehouse]) -> list[Warehouse]: ...


class NearestFirst:
    def candidates(self, warehouses: list[Warehouse]) -> list[Warehouse]:
        return sorted(warehouses, key=lambda w: w.distance_km)


class MostStockFirst:
    def candidates(self, warehouses: list[Warehouse]) -> list[Warehouse]:
        return sorted(warehouses, key=lambda w: -w.total_available())


@dataclass
class Order:
    order_id: str
    lines: list[OrderLine]
    status: str = "NEW"
    warehouse: str | None = None


class FulfilmentService:
    def __init__(self, warehouses: list[Warehouse], selector: WarehouseSelector) -> None:
        self._warehouses, self._selector = warehouses, selector
        self._shipments: dict[str, Shipment] = {}
        self._placed: set[str] = set()
        self._lock = threading.Lock()

    def place(self, order: Order) -> Shipment | None:
        with self._lock:                            # successful places only — rejected stays retryable
            if order.order_id in self._placed:
                return self._shipments.get(order.order_id)
        for wh in self._selector.candidates(self._warehouses):
            if wh.try_reserve_all(order.lines):
                with self._lock:
                    if order.order_id in self._placed:  # lost the race — undo and return winner
                        for line in order.lines:
                            wh.item(line.sku).release(line.qty)
                        return self._shipments.get(order.order_id)
                    order.status, order.warehouse = "RESERVED", wh.name
                    shipment = Shipment(f"TRK-{order.order_id}", order.order_id)
                    self._shipments[order.order_id] = shipment
                    self._placed.add(order.order_id)
                    return shipment
        order.status = "REJECTED"
        return None


if __name__ == "__main__":
    east, west = Warehouse("east", 100), Warehouse("west", 900)
    PurchaseOrder("PO-1", east, [OrderLine("LAPTOP", 10), OrderLine("MOUSE", 1)]).receive()
    po2 = PurchaseOrder("PO-2", west, [OrderLine("LAPTOP", 5), OrderLine("MOUSE", 20)])
    po2.receive(); po2.receive()                    # duplicate scan: still +5/+20 once
    print("east laptops:", east.item("LAPTOP").available, "| west mice:", west.item("MOUSE").available)

    svc = FulfilmentService([west, east], NearestFirst())

    # all-or-nothing: east has 1 mouse; the order wants 1 laptop + 2 mice -> falls to west
    o1 = Order("o-1", [OrderLine("LAPTOP", 1), OrderLine("MOUSE", 2)])
    svc.place(o1)
    print(o1.status, "from", o1.warehouse, "| east laptops still:", east.item("LAPTOP").available)

    # nobody can cover 100 laptops -> rejected, nothing reserved anywhere
    o2 = Order("o-2", [OrderLine("LAPTOP", 100)])
    print(svc.place(o2), o2.status)

    # concurrency: 50 buyers, 10 units in one warehouse -> exactly 10 win
    solo = Warehouse("solo", 1)
    solo.item("TV").receive(10)
    def buy(_: int) -> bool:
        return solo.try_reserve_all([OrderLine("TV", 1)])
    with ThreadPoolExecutor(max_workers=25) as pool:
        print("buyers who got a TV:", sum(pool.map(buy, range(50))), "| left:", solo.item("TV").available)

    ship = svc.place(Order("o-3", [OrderLine("MOUSE", 1)]))
    for s in (S.MANIFESTED, S.IN_TRANSIT, S.IN_TRANSIT, S.OUT_FOR_DELIVERY, S.DELIVERED):
        ship.advance(s)
    print("shipment:", ship.status.name)
    try:
        ship.advance(S.CREATED)
    except ValueError as err:
        print("rejected:", err)
```
<!-- slide -->
```csharp
public sealed class InventoryItem
{
    private readonly object _gate = new();
    private int _onHand, _reserved;

    public int Available { get { lock (_gate) return _onHand - _reserved; } }

    public void Receive(int qty)
    {
        if (qty <= 0) throw new ArgumentOutOfRangeException(nameof(qty));
        lock (_gate) _onHand += qty;                 // delta, not an absolute write
    }

    public bool TryReserve(int qty)
    {
        lock (_gate)
        {
            if (_onHand - _reserved < qty) return false;
            _reserved += qty;
            return true;
        }
    }

    public void Release(int qty) { lock (_gate) _reserved -= qty; }
}

public sealed record OrderLine(string Sku, int Qty);

public sealed class Warehouse(string name, int distanceKm)
{
    private readonly ConcurrentDictionary<string, InventoryItem> _items = new();
    public string Name { get; } = name;
    public int DistanceKm { get; } = distanceKm;

    public InventoryItem Item(string sku) => _items.GetOrAdd(sku, _ => new InventoryItem());

    public bool TryReserveAll(IEnumerable<OrderLine> lines)
    {
        var done = new List<OrderLine>();
        foreach (var line in lines)
        {
            if (Item(line.Sku).TryReserve(line.Qty)) { done.Add(line); continue; }
            foreach (var d in done) Item(d.Sku).Release(d.Qty);   // all-or-nothing
            return false;
        }
        return true;
    }
}

public enum ShipmentStatus { Created, Manifested, InTransit, OutForDelivery, Delivered, Exception }

public sealed class Shipment
{
    private static readonly Dictionary<ShipmentStatus, ShipmentStatus[]> Allowed = new()
    {
        [ShipmentStatus.Created]        = [ShipmentStatus.Manifested],
        [ShipmentStatus.Manifested]     = [ShipmentStatus.InTransit],
        [ShipmentStatus.InTransit]      = [ShipmentStatus.OutForDelivery, ShipmentStatus.Exception],
        [ShipmentStatus.Exception]      = [ShipmentStatus.InTransit],
        [ShipmentStatus.OutForDelivery] = [ShipmentStatus.Delivered],
        [ShipmentStatus.Delivered]      = [],
    };

    public ShipmentStatus Status { get; private set; } = ShipmentStatus.Created;

    public void Advance(ShipmentStatus to)
    {
        if (to == Status) return;                    // idempotent webhook
        if (!Allowed[Status].Contains(to))
            throw new InvalidOperationException($"illegal {Status} -> {to}");
        Status = to;
    }
}

public interface IWarehouseSelector
{
    IEnumerable<Warehouse> Candidates(IEnumerable<Warehouse> all);
}

public sealed class NearestFirst : IWarehouseSelector
{
    public IEnumerable<Warehouse> Candidates(IEnumerable<Warehouse> all) =>
        all.OrderBy(w => w.DistanceKm);
}
```
````

Expected output of the Python:

```text
east laptops: 10 | west mice: 20
RESERVED from west | east laptops still: 10
None REJECTED
buyers who got a TV: 10 | left: 0
shipment: DELIVERED
rejected: illegal transition DELIVERED -> CREATED
```

## Edges: where supply-chain designs go wrong

- **Read-modify-write on stock.** The puzzle. Cure: apply **relative deltas** (`UPDATE ... SET on_hand = on_hand + :d`), guard with a per-item lock or row lock, and keep an append-only **ledger** so the balance is the sum of movements and can be audited.
- **Partial reservation.** Reserving line 1 and then failing on line 2 leaves phantom reserved stock. Roll back, or reserve in a transaction.
- **Lock ordering.** If you ever need two locks (a transfer between warehouses), always acquire them in a canonical order (sorted by warehouse id); otherwise A to B and B to A deadlock.
- **Idempotency.** Duplicate "PO received" scans, duplicate checkout retries, duplicate carrier webhooks. Each subsystem needs a rule: ignore an event that changes nothing, and remember order ids.
- **Out-of-order events.** The carrier says `DELIVERED` before `IN_TRANSIT` arrives. The state machine rejects or queues the illegal jump; it does not silently overwrite.
- **Reservations that never expire.** An abandoned checkout holds stock forever. Give reservations a TTL and a sweeper, or release on order timeout.
- **Cross-subsystem calls inside locks.** Do not call a carrier API while holding an inventory lock: commit the reservation, *then* create the shipment (an outbox or event).
- **When not to over-model.** Split shipments, backorders, cross-docking and returns are follow-ups. Name the extension point and do not build them unprompted.

## When not to use the heavy version

| Situation | Do this instead |
| :--- | :--- |
| One warehouse, one SKU at a time | A single item with a lock; no selector |
| A small shop with a nightly stock count | A database table and an atomic `UPDATE`; skip the ledger classes |
| Orders never need rollback (single-line) | `try_reserve` alone; skip the all-or-nothing wrapper |
| A real multi-service platform | The database or a workflow engine owns the invariants; the objects here are the model |

## Which tool?

| You see | Do this |
| :--- | :--- |
| "Stock goes negative or vanishes" | Deltas under a per-item lock, plus a ledger |
| "An order has several lines" | `try_reserve_all` with rollback |
| "Choose the best warehouse" | A `WarehouseSelector` strategy |
| "Status is wrong or out of order" | A state machine with a transition table |
| "The same event arrives twice" | An idempotency rule per subsystem |
| "Move stock between two warehouses" | Lock in a canonical order, or avoid holding both |

## A recipe

```mermaid
flowchart TD
  A["Name the subsystems and invariants"] --> B["Item: deltas and a ledger"]
  B --> C["Lock per (warehouse, sku)"]
  C --> D["Order: reserve all or roll back"]
  D --> E["Selector strategy picks the warehouse"]
  E --> F["Shipment as a state machine"]
  F --> G["Idempotency and the multi-node answer"]
```

## Tricks and traps

> [!pitfall]
> **The sold-out peak (an illustrative pattern, not a named incident).** A receiving worker writes `on_hand = 5010` while checkout writes `on_hand = 9` from a stale read. The 5,000 delivered monitors vanish and the item shows "sold out" at peak traffic. The cause was not the race itself: it was **writing an absolute number**, which turns any interleaving into data loss. **Fix:** relative deltas, a per-item lock or row lock, and an append-only ledger so the balance can be recomputed and the drift found.

| Anti-pattern | Why it fails | Fix |
| :--- | :--- | :--- |
| `SupplyChainManager` God class | One change touches everything | Four subsystems and a thin coordinator |
| `stock = read(); write(stock - 1)` | Lost updates | An atomic delta or a per-item lock |
| Status as a free string | Impossible states, silent overwrites | An enum and a transition table |
| Reserve lines one by one without rollback | Phantom reservations | `try_reserve_all` with undo |
| `if warehouse.region == ...` in the service | Every new rule edits the core | `WarehouseSelector` |
| Calling the carrier API under a stock lock | Slow I/O blocks every buyer | Commit, then publish an event |
| A global lock for all inventory | Correct but serialises the company | A lock per `(warehouse, sku)` |

## Real-world examples

- **Warehouse management and order management systems:** stock, allocation and shipments as separate services with their own invariants.
- **Event sourcing and ledgers:** balances computed from an append-only log of movements.
- **Carrier tracking:** webhook events that repeat, arrive late and arrive out of order.
- **Transactional outbox:** commit the reservation, then publish the shipment event from the same transaction.

## Practice

Try each item before opening the answer.

### 1. By hand

An item has 10 on hand, 4 reserved. Another order asks for 7. What happens, and what goes in the ledger?

<details>
<summary>Answer</summary>

Available is 6, so `try_reserve(7)` returns `False` and writes **nothing**. Only successful changes are ledger entries.

</details>

### 2. Predict the output

```python
reserved = {"tv": 2}
done = [("tv", 2)]
for sku, qty in done:
    reserved[sku] -= qty
print(reserved, sum(reserved.values()))
```

<details>
<summary>Answer</summary>

```text
{'tv': 0} 0
```

The rollback leaves a `0` entry, not a missing key; the total reserved is 0, so nothing is held for the failed order.

</details>

### 3. Find the bug

```python
def reserve(item, qty):
    if item.on_hand - item.reserved >= qty:
        item.reserved += qty
        return True
    return False
```

<details>
<summary>Answer</summary>

Check-then-act is not atomic: two threads can both pass the check and over-reserve. Hold the item's lock around the check and the update, so `reserved <= on_hand` always holds.

</details>

### 4. A transfer between two warehouses

Two concurrent transfers go A to B and B to A. What is the risk?

<details>
<summary>Answer</summary>

Deadlock: each holds one lock and waits for the other. Acquire the locks in a canonical order (sorted by warehouse id) every time, or avoid holding both: decrement A, enqueue an "in transit" record, and increment B later.

</details>

### 5. Out-of-order webhook

`DELIVERED` arrives while the shipment is `CREATED`.

<details>
<summary>Answer</summary>

The transition table forbids it: reject (or park) the event instead of overwriting the state. Repeats of the current status are ignored, and a sequence number from the carrier gives strict ordering.

</details>

### 6. Support split shipments

<details>
<summary>Answer</summary>

Change the selector contract from "ordered warehouses" to a **plan**: a list of `(warehouse, lines)`. Reserve every part atomically (or compensate), create one shipment per part, and mark the order reserved only when all parts are. The state machine and inventory code stay unchanged.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Stock Item: Deltas, Reservations and an Audit Ledger](/practice/code/stock-ledger-item/):** change only by deltas, replay the balance.
- **[Fulfilment: All-or-Nothing Placement Across Warehouses](/practice/code/warehouse-reserve-all/):** selector strategy, rollback, idempotent place and cancel.
- **[Shipment State Machine](/practice/code/shipment-state-machine/):** legal edges, duplicates and rejected jumps.

More: [Inventory with Reservations](/practice/code/lld-inventory-reservations/) (holds per order).

## What you'd say in two minutes

> "I'd split this into four subsystems with their own invariants: Inventory, Procurement, Fulfilment and Logistics, and keep a thin `FulfilmentService` that only coordinates. Inventory is keyed by (warehouse, SKU); each item has its own lock and keeps `reserved <= on_hand`, and changes are *deltas* appended to a ledger, never absolute writes: that is what prevents lost updates between receiving and checkout. A purchase order's `receive` is idempotent. For an order, the selector, a Strategy with nearest first by default, returns candidate warehouses; `try_reserve_all` reserves every line or rolls back, so we never leave phantom reservations. Success creates a shipment, which is an explicit state machine with a transition table, so out-of-order carrier events are rejected and repeated ones are no-ops. Extensions are a split-shipment selector, reservation TTLs, and moving the stock invariant into the database for multi-node deployments."

## Mini interview Q&A

<details>
<summary><strong>1. Why lock per (warehouse, SKU) rather than globally? [BASIC]</strong></summary>

The invariant `reserved <= on_hand` is per item, so contention should be per item. A global lock is correct but throttles unrelated products; a per-item lock lets thousands of SKUs proceed in parallel.

</details>

<details>
<summary><strong>2. How do you make multi-item reservation all-or-nothing? [BASIC]</strong></summary>

Reserve each line in turn, remembering what succeeded; on the first failure release those and return false. In SQL, do it in one transaction. Either way no partial state is visible afterwards.

</details>

<details>
<summary><strong>3. Which pattern chooses the warehouse? [BASIC]</strong></summary>

Strategy: a `WarehouseSelector` interface with `NearestFirst`, `MostStockFirst`, and later a split-shipment planner. `FulfilmentService` depends only on the interface.

</details>

<details>
<summary><strong>4. A PO "received" message is delivered twice. What happens? [SCENARIO]</strong></summary>

Nothing extra: `receive()` checks the status under a lock and returns if it is already `RECEIVED`. Idempotency matters because brokers deliver at least once.

</details>

<details>
<summary><strong>5. Carrier webhooks arrive out of order. [SCENARIO]</strong></summary>

The state machine has a transition table. `DELIVERED` arriving while `CREATED` is illegal: reject it or park it until the missing events arrive; do not overwrite. Repeats of the *current* status are ignored. For strict ordering, include a sequence number or timestamp from the carrier.

</details>

<details>
<summary><strong>6. Why a ledger instead of just updating a counter? [TRICKY]</strong></summary>

A counter loses history and hides bugs. An append-only ledger of signed movements (`RECEIPT`, `RESERVE`, `DISPATCH`, `ADJUSTMENT`) lets you recompute and audit the balance, replay after a failure, and detect drift. You can still keep a cached counter for speed.

</details>

<details>
<summary><strong>7. Transfer 20 units from warehouse A to B concurrently with a reverse transfer. [TRICKY]</strong></summary>

Two locks means deadlock risk. Acquire them in a canonical order (sort by warehouse id) every time, or avoid holding both: decrement A, enqueue an "in transit" record, and increment B later.

</details>

<details>
<summary><strong>8. How would you support split shipments? [SCENARIO]</strong></summary>

Change the selector contract from "ordered warehouses" to a **plan**: `list[(warehouse, lines)]`. Reserve every part atomically (or compensate), create one shipment per part, and the order is `RESERVED` only when all parts are. The state machine and inventory code stay unchanged.

</details>

## Quiz

1. Why not write one `SupplyChainManager` class?
   - A) Python forbids it
   - B) It is too fast
   - C) It needs a lock
   - D) Each subsystem owns a different invariant
2. Why change stock by deltas?
   - A) Deltas are shorter
   - B) An absolute write from a stale read loses updates
   - C) Databases require it
   - D) It avoids the ledger
3. What does the ledger give you?
   - A) A way to recompute and audit the balance
   - B) Faster reads
   - C) Smaller memory
   - D) Automatic locking
4. What does all-or-nothing reservation do on a failed line?
   - A) Keeps the earlier lines
   - B) Retries forever
   - C) Rolls back the earlier lines
   - D) Cancels the warehouse
5. Which pattern picks the warehouse?
   - A) Strategy
   - B) Singleton
   - C) Facade
   - D) Decorator
6. What does a shipment state machine do with a repeat of the current status?
   - A) Raises an error
   - B) Ignores it as a duplicate
   - C) Reverts the state
   - D) Doubles the stock
7. How do you avoid deadlock in a two-warehouse transfer?
   - A) A bigger thread pool
   - B) A random delay
   - C) Acquire locks in a canonical order
   - D) No locks at all
8. Why not call the carrier API while holding the inventory lock?
   - A) Carriers are slow and the lock blocks every buyer
   - B) It is illegal
   - C) It breaks the ledger
   - D) Locks cannot be held across calls

<details>
<summary>Show Answer Key</summary>

1. **D**: different invariants and change reasons.
2. **B**: lost updates.
3. **A**: audit and recompute.
4. **C**: no phantom reservations.
5. **A**: swappable ranking.
6. **B**: a harmless duplicate.
7. **C**: canonical lock order.
8. **A**: slow I/O under a lock.

</details>

For more practice, take the full quiz set [Capstone: supply chain](/practice/quiz/lld-capstone-supply-chain/) (16 questions).

## Glossary

- **Subsystem:** a small part that owns its own state and invariant.
- **Delta:** a relative change (`+5`), as opposed to an absolute write.
- **Ledger:** an append-only list of movements; the balance is their sum.
- **All-or-nothing:** every line is reserved or none is, with rollback.
- **Selector:** the Strategy that ranks warehouses.
- **State machine:** statuses plus the table of legal transitions.
- **Idempotent:** repeating the operation has no further effect.

## One-page cheat sheet

> [!cheatsheet] Supply Chain & Multi-Warehouse Fulfilment — Master Cheat Sheet
> ### 1. Subsystem Boundaries & Inventory Invariant
> - **Four Subsystems:** `Inventory | Procurement | Fulfilment | Logistics` (never a monolithic `SupplyChainManager`).
> - **Inventory Invariant:** Lock per `(warehouse, sku)`, enforce `reserved <= on_hand`, and mutate stock via deltas backed by an append-only ledger.
> - **Procurement:** Guard `PO.receive()` with status checks so duplicate deliveries are idempotent.
>
> ### 2. Fulfilment, Logistics & Multi-Node Safety
> - **All-or-Nothing Fulfilment:** Rank warehouses via `Selector` (`Strategy`), call `try_reserve_all` with rollback on partial failure, then create shipment.
> - **Logistics FSM:** `Enum + ALLOWED` transition table—same-status webhooks are no-ops, illegal transitions are rejected.
> - **Deadlock & Scale:** Use canonical lock ordering for multi-warehouse transfers, idempotency sets for orders/POs/webhooks, and DB atomic deltas / row locks + transactional outbox across nodes.
>
> ### 3. Interview Verification Checklist
> - [ ] Keep each subsystem's invariant isolated behind its own boundary
> - [ ] Mutate stock with deltas + append-only ledger rather than stale absolute writes
> - [ ] Roll back all reserved lines if any line fails in `try_reserve_all`
> - [ ] Say aloud: *"Four subsystems, each owning one invariant; locks and deltas at the (warehouse, SKU) level."*

## Check yourself

> [!check]
> - I can split a platform into subsystems and name each invariant
> - I can change stock by deltas and replay it from a ledger
> - I can reserve several lines all-or-nothing with rollback
> - I can swap the warehouse selector without touching the service
> - I can model a shipment as a state machine and handle duplicates
> - I can name the deadlock and multi-node answers

## Go deeper on the site

- [Concurrency-Safe Design](../10-concurrency-safe-design/README.md): locks and aggregates
- [Behavioral Patterns I](../08-behavioral-patterns-i/README.md): Strategy and State
- [Capstone: Hotel Reservation](../22-capstone-project/README.md): the first capstone

## Further reading

- [Martin Fowler: Event Sourcing (the ledger idea)](https://martinfowler.com/eaaDev/EventSourcing.html)
- [Microservices.io: Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html)
- [Python `threading` documentation](https://docs.python.org/3/library/threading.html)

## Summary

- **Subsystem decomposition:** Split the platform into `Inventory`, `Procurement`, `Fulfilment`, and `Logistics` so each subsystem owns a single invariant instead of a God `SupplyChainManager`.
- **Delta-based inventory:** Lock at `(warehouse, sku)` granularity, enforce `reserved <= on_hand` using relative deltas, and record an append-only ledger for auditability.
- **All-or-nothing allocation & FSMs:** Rank warehouses via a `Strategy`, reserve multi-line orders atomically with rollback on failure, and model shipments with an explicit `ALLOWED` state table.
- **Idempotency & scale:** Deduplicate order IDs, PO receipts, and same-state carrier webhooks, order multi-warehouse locks canonically, and use DB atomic deltas + transactional outbox across nodes.

## Conclusion

You have now designed a booking system (22) and a multi-subsystem platform (23) with the same toolkit: **name the invariant, choose the smallest aggregate that owns it, lock or version at that boundary, keep rules behind Strategy and State, and say what you would add next.** Take that into the [LLD Interview Playbook](../21-lld-interview-playbook/README.md) and the question banks in tracks [24](../24-oop-interview-questions/README.md) to [27](../27-python-interview/README.md).
