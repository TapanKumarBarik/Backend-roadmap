> **Track:** [38 · Transactional Key-Value Store & Order State Machine](../README.md) · **Part 2 of 2**

# 38.2 · Order & Payment State Machine

<!-- hero: lld -->
**Low-Level Design · Lecture 38.2 · 25 minutes** · Prerequisites: [38.1 · In-Memory Transactional Key-Value Store (`BEGIN`, `COMMIT`, `ROLLBACK`)](../01-transactional-kv-store/README.md) and [08 · Behavioral Patterns I (State)](../../08-behavioral-patterns-i/README.md).

> [!sixty]
> 1. Write the legal moves as a **table**: from-state to the set of allowed next states.
> 2. Terminal states (`DELIVERED`, `CANCELLED`, `REFUNDED`) allow no moves.
> 3. A repeated event id must be a **no-op** (`duplicate`), not a second transition.
> 4. An illegal or out-of-order jump is **rejected** with a clear reason, never applied.
> 5. Keep a history so you can audit how an order got here.

> [!TIP]
> **Study pack** · [Case 38.02 · A duplicate payment callback · PDF](/notes/lld-study-pack/lld-machine-coding-extensions.pdf)

## Roadmap

An order that can be paid twice, shipped before it is paid, or refunded twice is a bug that costs money. This lecture puts the legal moves of an order in **one table**, makes a repeated event a harmless no-op, adds a **version number** so two writers cannot both win, and puts early events in order before they reach the machine.

After this lecture you will be able to:

- write the legal moves of an order as a table and reject every other jump
- treat a repeated event id as a duplicate, not a second transition
- use a version number so two writers cannot both win
- put webhooks that arrive early in order before they reach the state machine
- explain why a refund needs both a state guard and a version check

> [!key] **The legal moves are data, the event id makes it idempotent, the version makes it safe.** Check the duplicate first, then the table, and remember an event only after its move succeeded.

<!-- play: lld-pattern-selector-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw the order states with their legal arrows, then mark which arrows a late `SHIPPED` webhook would try to use.

## A puzzle: a webhook that arrived twice and one that arrived early

An order is paid, the same event arrives again, a delivery event arrives before shipping, then shipping and delivery arrive in order, and finally a refund arrives. What does each call say?

```python
ALLOWED = {
    "CREATED": {"PAID", "CANCELLED"},
    "PAID": {"SHIPPED", "REFUNDED"},
    "SHIPPED": {"DELIVERED"},
    "DELIVERED": set(),
    "CANCELLED": set(),
    "REFUNDED": set(),
}


class Order:
    def __init__(self):
        self.state = "CREATED"
        self.seen = set()
        self.history = ["CREATED"]

    def apply(self, event_id, target):
        if event_id in self.seen:
            return "duplicate"                           # idempotent: same webhook twice
        if target not in ALLOWED[self.state]:
            return f"rejected {self.state}->{target}"
        self.seen.add(event_id)
        self.state = target
        self.history.append(target)
        return "ok"


o = Order()
print(o.apply("e1", "PAID"))
print(o.apply("e1", "PAID"))
print(o.apply("e2", "DELIVERED"))                         # out of order: skips SHIPPED
print(o.apply("e3", "SHIPPED"), o.apply("e4", "DELIVERED"))
print(o.apply("e5", "REFUNDED"))                          # terminal state
print(o.history)
```

<details>
<summary>Answer</summary>

```text
ok
duplicate
rejected PAID->DELIVERED
ok ok
rejected DELIVERED->REFUNDED
['CREATED', 'PAID', 'SHIPPED', 'DELIVERED']
```

The first `PAID` event works (`ok`). The same event id again is `duplicate` and changes nothing. A `DELIVERED` event that skips `SHIPPED` is `rejected PAID->DELIVERED`. Then `SHIPPED` and `DELIVERED` both work (`ok ok`). A refund after delivery is `rejected DELIVERED->REFUNDED` because `DELIVERED` is terminal. The history is `['CREATED', 'PAID', 'SHIPPED', 'DELIVERED']`.

</details>

---

---

## 1. Visual Mental Model: Order Lifecycle & Terminal States

```mermaid
flowchart TD
    CREATED["CREATED"] -->|"pay()"| PAID["PAID"]
    CREATED -->|"cancel()"| CANCELLED["CANCELLED\n(Terminal)"]
    PAID -->|"ship()"| SHIPPED["SHIPPED"]
    PAID -->|"refund()"| REFUNDED["REFUNDED\n(Terminal)"]
    SHIPPED -->|"deliver()"| DELIVERED["DELIVERED\n(Terminal)"]

    classDef init fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef active fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    classDef done fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef term fill:#ef4444,stroke:#b91c1c,stroke-width:2px,color:#fff;

    class CREATED init;
    class PAID,SHIPPED active;
    class DELIVERED done;
    class CANCELLED,REFUNDED term;
```

---

## 2. Production War Story: The Concurrent Refund & Out-of-Order Webhook Loss

### The Incident
An e-commerce checkout service stored `order.status` as a plain string column updated via `UPDATE orders SET status = $1 WHERE id = $2` with no transition validation or version check:
1. A warehouse worker clicked **Ship Order** (`PAID -> SHIPPED`) at the exact millisecond a customer clicked **Cancel & Refund** (`PAID -> REFUNDED`).
2. Both handlers read `status == "PAID"` from PostgreSQL, passed their `if status == "PAID":` checks, and overwrote each other—shipping the `$650` electronics item **and** issuing a full refund.
3. Worse, a duplicate payment-gateway webhook re-delivered `PAY` on a `DELIVERED` order, resetting `status` back to `PAID` and triggering a second warehouse pick ticket.

**Step 1: Warehouse Ship Wins Optimistic Lock**

```mermaid
sequenceDiagram
    autonumber
    participant WH as Warehouse Worker
    participant FSM as OrderFSM (v2, PAID)
    participant DB as Orders DB (Lock)

    WH->>FSM: apply(SHIP, expected_version=2)
    FSM->>DB: UPDATE ... SET state=SHIPPED, v=3 WHERE v=2
    DB-->>FSM: 1 row updated (Success!)
```

**Step 2: Concurrent Customer Refund Rejected**

```mermaid
sequenceDiagram
    autonumber
    participant Cust as Customer Refund API
    participant FSM as OrderFSM (v2, PAID)
    participant DB as Orders DB (Lock)

    Cust->>FSM: apply(REFUND, expected_version=2)
    FSM->>DB: UPDATE ... SET state=REFUNDED, v=3 WHERE v=2
    DB-->>FSM: 0 rows -> OptimisticLockError (409 Conflict)!
    Note over Cust,DB: Double-action prevented! Warehouse shipped · Refund rejected.
```

### The Verified Fix
1. **Explicit Transition Map + Guard Checks:** Reject any `(state, event)` pair not in `TRANSITIONS` with a domain error.
2. **Optimistic Concurrency (`version`):** Every `apply()` requires `expected_version` and increments `version` atomically—turning concurrent races into deterministic `409 Conflict` retries.
3. **Idempotent Event Keys + Audit Log:** Record processed `event_id`s and append `(from_state, event, to_state, timestamp)` to an immutable audit trail.

---

## 3. Production Implementation (Python & C#)

### Python: `Order` FSM with Transition Table, Optimistic Locking & Audit Log

```python
from __future__ import annotations
from dataclasses import dataclass
from datetime import datetime, timezone
from enum import Enum
import threading


class OrderState(str, Enum):
    CREATED = "CREATED"
    PAID = "PAID"
    SHIPPED = "SHIPPED"
    DELIVERED = "DELIVERED"
    CANCELLED = "CANCELLED"
    REFUNDED = "REFUNDED"


class OrderEvent(str, Enum):
    PAY = "PAY"
    CANCEL = "CANCEL"
    SHIP = "SHIP"
    DELIVER = "DELIVER"
    REFUND = "REFUND"


TRANSITIONS: dict[tuple[OrderState, OrderEvent], OrderState] = {
    (OrderState.CREATED, OrderEvent.PAY): OrderState.PAID,
    (OrderState.CREATED, OrderEvent.CANCEL): OrderState.CANCELLED,
    (OrderState.PAID, OrderEvent.SHIP): OrderState.SHIPPED,
    (OrderState.PAID, OrderEvent.REFUND): OrderState.REFUNDED,
    (OrderState.SHIPPED, OrderEvent.DELIVER): OrderState.DELIVERED,
}


@dataclass(frozen=True)
class TransitionRecord:
    from_state: OrderState
    event: OrderEvent
    to_state: OrderState
    version: int
    occurred_at: str


class Order:
    def __init__(self, order_id: str) -> None:
        self.order_id = order_id
        self.state = OrderState.CREATED
        self.version = 1
        self._processed_events: set[str] = set()
        self.history: list[TransitionRecord] = []
        self._lock = threading.Lock()

    def apply(
        self,
        event: OrderEvent,
        expected_version: int | None = None,
        event_id: str | None = None,
    ) -> OrderState:
        with self._lock:
            if event_id and event_id in self._processed_events:
                return self.state
            if expected_version is not None and expected_version != self.version:
                raise RuntimeError(f"Version conflict: expected {expected_version}, got {self.version}")

            key = (self.state, event)
            if key not in TRANSITIONS:
                raise ValueError(f"Illegal transition: {self.state.value} + {event.value}")

            prev = self.state
            self.state = TRANSITIONS[key]
            self.version += 1
            if event_id:
                self._processed_events.add(event_id)
            self.history.append(
                TransitionRecord(prev, event, self.state, self.version, datetime.now(timezone.utc).isoformat())
            )
            return self.state


if __name__ == "__main__":
    o = Order("ORD-1")
    o.apply(OrderEvent.PAY, expected_version=1, event_id="evt-pay-1")
    o.apply(OrderEvent.PAY, event_id="evt-pay-1")  # idempotent duplicate webhook
    o.apply(OrderEvent.SHIP, expected_version=2)
    print(o.state, f"v{o.version}", len(o.history))
```

### C#: `OrderFsm` with Transition Map, Optimistic Version & Idempotency

```csharp
using System;
using System.Collections.Generic;

public enum OrderStatus { Created, Paid, Shipped, Delivered, Cancelled, Refunded }
public enum OrderTrigger { Pay, Cancel, Ship, Deliver, Refund }

public sealed class OrderFsm
{
    private static readonly Dictionary<(OrderStatus, OrderTrigger), OrderStatus> Map = new()
    {
        [(OrderStatus.Created, OrderTrigger.Pay)] = OrderStatus.Paid,
        [(OrderStatus.Created, OrderTrigger.Cancel)] = OrderStatus.Cancelled,
        [(OrderStatus.Paid, OrderTrigger.Ship)] = OrderStatus.Shipped,
        [(OrderStatus.Paid, OrderTrigger.Refund)] = OrderStatus.Refunded,
        [(OrderStatus.Shipped, OrderTrigger.Deliver)] = OrderStatus.Delivered,
    };

    private readonly HashSet<string> _seenEventIds = new();
    private readonly object _lock = new();

    public OrderStatus Status { get; private set; } = OrderStatus.Created;
    public int Version { get; private set; } = 1;

    public OrderStatus Apply(OrderTrigger trigger, int? expectedVersion = null, string? eventId = null)
    {
        lock (_lock)
        {
            if (eventId is not null && _seenEventIds.Contains(eventId))
                return Status;
            if (expectedVersion.HasValue && expectedVersion.Value != Version)
                throw new InvalidOperationException($"Version conflict: expected {expectedVersion}, actual {Version}");
            if (!Map.TryGetValue((Status, trigger), out var next))
                throw new InvalidOperationException($"Illegal: {Status} -> {trigger}");

            Status = next;
            Version++;
            if (eventId is not null) _seenEventIds.Add(eventId);
            return Status;
        }
    }
}
```

---

## 4. Production Anti-Patterns

| Anti-Pattern | Symptom | Why It Hurts | Production Fix |
| :--- | :--- | :--- | :--- |
| **Raw `order.status = "SHIPPED"` setters** | Orders jump from `CREATED` to `DELIVERED` skipping payment | Bypasses invariants and leaks revenue | Encapsulate transitions inside `apply(event)` + transition map |
| **Missing optimistic `version` check** | Concurrent `SHIP` & `REFUND` both succeed | Lost updates cause double-payouts or free shipments | Add `version` CAS (`WHERE id = $1 AND version = $2`) |
| **Non-idempotent webhook handlers** | Duplicate `PAY` / `REFUND` webhooks trigger errors or double work | Payment gateways guarantee at-least-once delivery | Deduplicate on `event_id` before applying transitions |
| **Giant `if/elif` state logic in controllers** | Transition rules duplicated across API, CLI, and cron jobs | Rules drift out of sync across services | Centralize a single `OrderFsm` domain aggregate |

---

## 5. Interview Exercises & Q&A

<details>
<summary><b>Exercise 1 (Easy): Transition Dictionary vs. Full State Pattern Classes</b></summary>

**Question:** When should you upgrade from a `TRANSITIONS[(state, event)] -> next_state` dictionary to full `OrderState` GoF State classes?

**Answer:** Use a transition dictionary when states are pure labels with simple rules. Upgrade to full State classes (`CreatedState`, `PaidState`, `ShippedState`) when each state carries distinct **side effects**, **guard predicates** (e.g., `PaidState.refund()` checks `refund_window_days <= 30`), or **state-specific data** (`payment_id`, `tracking_number`).
</details>

<details>
<summary><b>Exercise 2 (Medium): Handling Out-of-Order Webhooks (`DELIVERED` Before `SHIPPED`)</b></summary>

**Question:** A carrier webhook reports `DELIVER` 200ms *before* the warehouse worker's `SHIP` event arrives. How should the state machine handle it?

**Answer:** The state machine must **reject** `PAID + DELIVER` as an illegal transition (never silently corrupt state). In an event-driven architecture, the consumer either NACKs/retries the `DELIVER` event with short backoff until `SHIP` commits, or stores it in a pending-events table and re-evaluates once `SHIPPED` is reached.
</details>

<details>
<summary><b>Exercise 3 (Hard): Persisting State Transitions Atomically with Side Effects (Outbox Pattern)</b></summary>

**Question:** When `CREATED -> PAID` commits, you must also publish an `OrderPaid` event to Kafka to notify the warehouse. What if the DB commit succeeds and Kafka fails?

**Answer:** Never do dual writes (`db.commit()` then `kafka.send()`). Use the **Transactional Outbox Pattern**: inside the **same** database transaction that updates `orders.state = 'PAID'` and increments `version`, insert an `OrderPaid` row into an `outbox` table. A separate relay worker tails the `outbox` table and publishes to Kafka with at-least-once guarantees.
</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Order State Machine: A Table, Duplicate Events and History](/practice/code/order38-transition-table/):** legal moves in one table, repeated events ignored, every move in the history.
- **[Order Store: Optimistic Version Check on Every Save](/practice/code/order38-optimistic-save/):** a store that accepts a change only from a writer who saw the current version.
- **[Order Events: Release Webhooks in Sequence Order](/practice/code/order38-event-sequencer/):** buffer early events, ignore repeats, release every event that is ready.

More practice on the same ideas:

- **[Order State Machine](/practice/code/lld-order-state-machine/):** build the transitions.
- **[Shipment State Machine: Idempotent Events, Rejected Jumps](/practice/code/shipment-state-machine/):** the same ideas for shipments.
- **[Resilient Circuit Breaker State Machine](/practice/code/circuit-breaker-state-machine/):** a state machine in resilience.
- **[Order Status Door](/practice/code/order-status-door/):** status changes through one door.

For more practice, take the full quiz set [Order and payment state machine: allowed moves and idempotent events](/practice/quiz/lld-order-state-machine-idempotent/) (16 questions).

## What you'd say in two minutes

> "I write the lifecycle as a table from each state to the set of states it may move to, and terminal states have an empty set. `apply` checks the event id first, so a webhook that arrives twice is answered with duplicate, then checks the table, and only after the move succeeded does it remember the id, so an event that came too early can be retried. To stop two writers both refunding, every save carries the version it read and is rejected with a conflict if the version moved. Events that arrive out of order wait in a small buffer until the missing sequence number shows up."

## One-page cheat sheet

```text
CREATED -> PAID, CANCELLED
PAID    -> SHIPPED, REFUNDED
SHIPPED -> DELIVERED
DELIVERED, CANCELLED, REFUNDED: terminal (no moves)
apply(event_id, target):
  1. event_id seen?        -> "duplicate" (no change)
  2. target in table?      -> else reject, do NOT remember the id
  3. move, version += 1, remember the id
save(order, new_state, expected_version): stale version -> conflict, then retry or give up
Out of order: buffer by sequence number, release in order
```

---

## Check yourself

> [!cheatsheet] Order & Payment State Machine — Master Cheat Sheet
> ### 1. Transition Table, Idempotency & Concurrency
> - **Data-Driven Table:** Define `ALLOWED: dict[State, set[State]]`; terminal states (`DELIVERED`, `CANCELLED`, `REFUNDED`) map to `set()`.
> - **Idempotent `apply()`:** Check `event_id in seen` first (return `"duplicate"`), then check `target in ALLOWED[state]`; record `event_id` **only after** the transition succeeds.
> - **Optimistic Locking:** Carry `expected_version` on every save (`UPDATE ... SET state=?, version=version+1 WHERE id=? AND version=?`) so concurrent refunds/cancels cannot both win.
> - **Out-of-Order & Outbox:** Buffer early webhooks by sequence number (or retry `DELIVER` until `SHIP` commits) and emit downstream Kafka events via the **Transactional Outbox** in the same DB transaction.
>
> ### 2. Design & Interview Checklist
> - [ ] Never record an `event_id` when a transition is rejected (so an early event can be retried later)
> - [ ] Keep an append-only transition `history` for auditing
> - [ ] Combine state guard + optimistic version check on financial transitions like `REFUNDED`
> - [ ] Never dual-write DB + Kafka outside one transaction

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Order State Machine Quiz](/practice/quiz/lld-sys-38-02-order-state-machine/).

<details>
<summary><strong>1. Why should <code>apply()</code> record <code>event_id</code> only <em>after</em> the state transition succeeds?</strong></summary>

If an event arrives early (e.g., <code>DELIVERED</code> before <code>SHIPPED</code>) and is rejected, recording its <code>event_id</code> on rejection would cause future legitimate retries of that same event to be falsely treated as duplicates.
</details>

<details>
<summary><strong>2. What does an empty set <code>set()</code> in the <code>ALLOWED</code> table represent?</strong></summary>

A <strong>terminal state</strong> (such as <code>DELIVERED</code>, <code>CANCELLED</code>, or <code>REFUNDED</code>) from which no further transitions are permitted.
</details>

<details>
<summary><strong>3. How does optimistic version checking prevent two concurrent refund requests from both succeeding?</strong></summary>

Both readers load <code>version = V</code>. The first writer updates the state and increments <code>version</code> to <code>V + 1</code>; the second writer's save fails with a version conflict because <code>expected_version (V) != current_version (V + 1)</code>.
</details>

<details>
<summary><strong>4. How should the system handle a carrier <code>DELIVERED</code> webhook that arrives 200ms before <code>SHIPPED</code>?</strong></summary>

The state machine must reject <code>PAID -&gt; DELIVERED</code> rather than corrupting state; the event consumer either buffers it in a sequence buffer or NACKs/retries it with short backoff until <code>SHIPPED</code> commits.
</details>

<details>
<summary><strong>5. Why use the Transactional Outbox pattern instead of calling Kafka right after <code>db.commit()</code>?</strong></summary>

If the DB commit succeeds and the Kafka publish fails (or the process crashes between them), downstream services miss the event. Writing the event to an <code>outbox</code> table in the same DB transaction guarantees atomicity.
</details>

<details>
<summary><strong>6. What is the correct check order inside <code>apply(event_id, target)</code>?</strong></summary>

1) Check if <code>event_id</code> was already seen (return <code>"duplicate"</code>); 2) check if <code>target</code> is in <code>ALLOWED[state]</code> (else reject); 3) update state, version, history, and record <code>event_id</code>.
</details>

---

## Summary

- **Explicit transition table:** Represent legal moves as data (`state -> set[next_states]`) with empty sets for terminal states.
- **Safe idempotency:** Deduplicate on `event_id` first, validate against the table second, and record `event_id` only on success.
- **Optimistic concurrency:** Enforce `expected_version` on saves to prevent double-refunds or lost updates.
- **Event ordering & atomicity:** Sequence out-of-order webhooks before applying and publish side effects via the Transactional Outbox.

> [!check]
> - I can write the legal moves of an order as a table and reject every other jump
> - I can treat a repeated event id as a duplicate, not a second transition
> - I can use a version number so two writers cannot both win
> - I can put webhooks that arrive early in order before they reach the state machine
> - I can explain why a refund needs both a state guard and a version check

## Go deeper on the site

- [38.1 · In-Memory Transactional Key-Value Store (`BEGIN`, `COMMIT`, `ROLLBACK`)](../01-transactional-kv-store/README.md): the previous lecture
- [Track 38 overview](../README.md)

## Further reading

- [Python docs: `enum`, named states instead of strings](https://docs.python.org/3/library/enum.html)
- [Refactoring.Guru: the State pattern](https://refactoring.guru/design-patterns/state)
- [Stripe docs: webhooks (duplicate and out-of-order events)](https://docs.stripe.com/webhooks)
- [Martin Fowler: Optimistic Offline Lock](https://martinfowler.com/eaaCatalog/optimisticOfflineLock.html)

## Next

**[Back to the track overview](../README.md)**: pick the next track.
