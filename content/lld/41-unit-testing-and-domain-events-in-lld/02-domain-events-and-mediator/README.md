> **Track:** [41 · Unit Testing & Domain Events](../README.md) · **Part 2 of 2**

# 41.2 · Domain Events & In-Process Mediator

<!-- hero: lld -->
**Low-Level Design · Lecture 41.2 · 25 minutes** · Prerequisites: [41.1 · Designing for Testability](../01-unit-testing-fakes-mocks/README.md).

> [!sixty]
> 1. A **command** (`PayOrder`) says "do this": one handler, and it can be refused. An **event** (`OrderPaid`) says "this happened": zero or more handlers, and it cannot be vetoed.
> 2. The aggregate changes its own state and **records** an immutable event; it does not call email or loyalty code.
> 3. The service **publishes** the recorded events only after the change succeeded, so a failed change announces nothing.
> 4. The bus runs each handler on its own, so one failing handler cannot stop the others or roll back the payment.
> 5. For a side effect that must not be lost, store the event in the same transaction (an outbox) instead of relying on an in-process bus.

> [!TIP]
> **Study pack** · [Case 41.02 · An event after a successful change · PDF](/notes/lld-study-pack/lld-machine-coding-extensions.pdf)

## Roadmap

When `OrderService.pay()` also sends the email, awards points and writes the audit log, one slow or failing side effect can break a payment. This lecture splits the work: the order **changes state and records an event**, a small bus tells whoever is interested, and a mediator sends commands to exactly one handler. **The lecture shows C# and Python; the judged problems run in Python.**

After this lecture you will be able to:

- tell a command from a domain event
- make an aggregate record immutable events instead of calling other services
- publish events only after the state change succeeded
- isolate handlers so one failure does not stop the others
- explain when an outbox is needed instead of an in-process bus

> [!key] **A command has one handler and can be refused; an event is a fact with zero or more handlers.** The aggregate records the event, the service publishes it after success, and a failing handler never breaks the payment.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `Order`, `OrderService`, `EventBus` and three handlers, and mark where a handler error stops.

## A puzzle: a handler that fails, and a second payment

An order is paid and its event goes to three handlers, the second of which fails. Then the same order is paid again. What does each line print?

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class OrderPaid:
    order_id: str


class Bus:
    def __init__(self):
        self.handlers = []

    def subscribe(self, handler):
        self.handlers.append(handler)

    def publish(self, event):
        errors = []
        for handler in self.handlers:
            try:
                handler(event)
            except Exception as error:
                errors.append(str(error))
        return errors


class Order:
    def __init__(self, order_id):
        self.order_id, self.state, self.events = order_id, "NEW", []

    def pay(self):
        if self.state != "NEW":
            raise ValueError("already " + self.state)
        self.state = "PAID"
        self.events.append(OrderPaid(self.order_id))


log = []
bus = Bus()
bus.subscribe(lambda e: log.append("receipt " + e.order_id))
bus.subscribe(lambda e: 1 / 0)
bus.subscribe(lambda e: log.append("points " + e.order_id))

order = Order("o1")
order.pay()
errors = [bus.publish(e) for e in order.events]
print(log)
print(errors)
try:
    order.pay()
except ValueError as error:
    print("second pay:", error)
print(len(order.events))
```

<details>
<summary>Answer</summary>

```text
['receipt o1', 'points o1']
[['division by zero']]
second pay: already PAID
1
```

The failing second handler raises `ZeroDivisionError`, but the bus catches it, so the third handler still runs and the log has both `receipt o1` and `points o1`; the error is returned, not raised (`[['division by zero']]`). The second `pay()` is refused because the order is already `PAID`, and **no second event is recorded**, so `order.events` still holds exactly one event and nothing is announced twice.

</details>

## Why Tightly Coupled Services Break in Production

### The "God `OrderService` & SMTP Outage" Incident

A retail backend's `OrderService.pay()` directly injected `EmailService`, `LoyaltyService`, `FraudAuditService`, and `WarehouseNotifier`:

1. **Bloated Constructor & Blast Radius:** `OrderService.__init__` took 9 dependencies. Whenever `EmailService` needed a new template dependency, 40 `OrderService` unit tests broke.
2. **Cascading Failure:** When the third-party SMTP provider went down for 10 minutes, `EmailService.send_receipt()` threw an exception inside `OrderService.pay()`. That rolled back the entire payment confirmation—causing customers to be charged by Stripe while their orders remained stuck in `PENDING`!
3. **Mutation Side-Effects:** One listener mutated the shared `order` dictionary in-place, causing the subsequent `AuditLogHandler` to log modified amounts instead of what the customer actually paid.
4. **The Verified Fix:**
   - `OrderService.pay()` commits the order state and publishes an immutable `OrderPaid` event to `EventBus`.
   - Side-effect handlers (`SendReceiptHandler`, `AwardPointsHandler`) subscribe to `OrderPaid` independently.
   - For critical side-effects, persist `Order` + `OutboxEvent` in the **same DB transaction** (Transactional Outbox) so an email outage never rolls back a confirmed payment.

| Dimension | Tightly Coupled Calls | Domain Events + Mediator |
| :--- | :--- | :--- |
| **`OrderService` Dependencies** | 6–10 injected services | 1 (`EventBus` / `IMediator`) + `OrderRepo` |
| **Adding a New Side-Effect** | Modify `OrderService.pay()` (violates OCP) | Register a new `Handler` (Open-Closed Principle!) |
| **Failure Isolation** | SMTP failure can crash checkout | Handler errors isolated or retried via Outbox |
| **Unit Testing** | Must stub 8 unrelated services | Assert `[OrderPaid(...)]` was published |

---

## First-Principles Mental Model: Commands vs. Events

Understanding the difference between a **Command** and a **Domain Event** prevents 90% of event-driven architecture mistakes:

- **Command** (`PayOrder`, `ReserveSeat`): Imperative, directed to **one** handler, can be **rejected** if invariants fail.
- **Domain Event** (`OrderPaid`, `SeatReserved`): Past-tense **fact** that already happened, broadcast to **zero or more** independent handlers, **cannot be vetoed**.

In an **In-Process Mediator** (`EventBus` / `MediatR`), publishing happens synchronously in memory—making it fast and trivial to test, while keeping modules cleanly decoupled.

**Step 1: Persist Order & Publish Event**

```mermaid
flowchart LR
    ORD["OrderService.pay()"] -->|"1. Save Order (PAID)"| DB[("Database")]
    ORD -->|"2. publish(OrderPaid)"| BUS["InProcessEventBus / Mediator"]

    style ORD fill:#1e3a5f,stroke:#60a5fa,color:#f8fafc
    style BUS fill:#312e81,stroke:#a78bfa,color:#f8fafc
    style DB fill:#065f46,stroke:#34d399,color:#f8fafc
```

**Step 2: Handler Fan-Out**

```mermaid
flowchart LR
    BUS["InProcessEventBus / Mediator"] -->|"subscribe(OrderPaid)"| H1["SendReceiptHandler"]
    BUS -->|"subscribe(OrderPaid)"| H2["AwardPointsHandler"]
    BUS -->|"subscribe(OrderPaid)"| H3["AuditLogHandler"]

    style BUS fill:#312e81,stroke:#a78bfa,color:#f8fafc
    style H1 fill:#14532d,stroke:#4ade80,color:#f8fafc
    style H2 fill:#14532d,stroke:#4ade80,color:#f8fafc
    style H3 fill:#14532d,stroke:#4ade80,color:#f8fafc
```

**Step 1: Payment & Event Publish**

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant Svc as OrderService
    participant Bus as InProcessEventBus

    Customer->>Svc: pay(order_id="ORD-99", cents=4900)
    Svc->>Svc: Mark order PAID
    Svc->>Bus: publish(OrderPaid("ORD-99", 4900))
    Bus-->>Svc: Done
    Svc-->>Customer: OrderConfirmation("ORD-99")
```

**Step 2: Decoupled Handler Fan-Out**

```mermaid
sequenceDiagram
    autonumber
    participant Bus as InProcessEventBus
    participant Receipt as SendReceiptHandler
    participant Loyalty as AwardPointsHandler

    Bus->>Receipt: handle(OrderPaid)
    Receipt-->>Bus: Email queued
    Bus->>Loyalty: handle(OrderPaid)
    Loyalty-->>Bus: +49 points awarded
```

---

## Full Production Implementation (Python & C#)

### Python (`3.12+`)

```python
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Callable, Type, TypeVar

E = TypeVar("E")


@dataclass(frozen=True)
class OrderPaid:
    order_id: str
    user_id: str
    amount_cents: int
    occurred_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


class EventBus:
    def __init__(self) -> None:
        self._handlers: dict[Type[object], list[Callable[[object], None]]] = defaultdict(list)

    def subscribe(self, event_type: Type[E], handler: Callable[[E], None]) -> None:
        self._handlers[event_type].append(handler)  # type: ignore[arg-type]

    def publish(self, event: object) -> list[Exception]:
        errors: list[Exception] = []
        # Snapshot handler list so dynamic subscriptions during dispatch are safe
        for handler in list(self._handlers.get(type(event), [])):
            try:
                handler(event)
            except Exception as exc:  # Isolate handler failures
                errors.append(exc)
        return errors


class OrderService:
    def __init__(self, bus: EventBus) -> None:
        self._bus = bus
        self.paid_orders: set[str] = set()

    def pay(self, order_id: str, user_id: str, amount_cents: int) -> None:
        if amount_cents <= 0:
            raise ValueError("amount_cents must be positive")
        if order_id in self.paid_orders:
            return  # Idempotent guard
        self.paid_orders.add(order_id)
        self._bus.publish(OrderPaid(order_id, user_id, amount_cents))


if __name__ == "__main__":
    bus = EventBus()
    loyalty_points: dict[str, int] = defaultdict(int)
    published: list[OrderPaid] = []

    def failing_analytics(_evt: OrderPaid) -> None:
        raise RuntimeError("Analytics service unreachable")

    bus.subscribe(OrderPaid, published.append)
    bus.subscribe(OrderPaid, failing_analytics)
    bus.subscribe(
        OrderPaid,
        lambda e: loyalty_points.__setitem__(
            e.user_id, loyalty_points[e.user_id] + e.amount_cents // 100
        ),
    )

    svc = OrderService(bus)
    svc.pay("ORD-99", "USR-7", 4900)
    assert len(published) == 1
    assert loyalty_points["USR-7"] == 49
    print("OrderPaid handled cleanly despite analytics failure!")
```

### C# (`12 / .NET 8+`)

```csharp
using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public interface IDomainEvent { DateTimeOffset OccurredAt { get; } }

public sealed record OrderPaidEvent(string OrderId, string UserId, int AmountCents) : IDomainEvent
{
    public DateTimeOffset OccurredAt { get; } = DateTimeOffset.UtcNow;
}

public interface IEventHandler<in TEvent> where TEvent : IDomainEvent
{
    Task HandleAsync(TEvent evt, CancellationToken ct = default);
}

public sealed class InProcessEventBus
{
    private readonly Dictionary<Type, List<Func<IDomainEvent, CancellationToken, Task>>> _handlers = new();

    public void Subscribe<TEvent>(IEventHandler<TEvent> handler) where TEvent : IDomainEvent
    {
        var type = typeof(TEvent);
        if (!_handlers.TryGetValue(type, out var list))
            _handlers[type] = list = new();

        list.Add((evt, ct) => handler.HandleAsync((TEvent)evt, ct));
    }

    public async Task<IReadOnlyList<Exception>> PublishAsync<TEvent>(
        TEvent evt,
        CancellationToken ct = default) where TEvent : IDomainEvent
    {
        var errors = new List<Exception>();
        if (!_handlers.TryGetValue(typeof(TEvent), out var list)) return errors;

        foreach (var handler in list.ToArray())
        {
            try
            {
                await handler(evt, ct).ConfigureAwait(false);
            }
            catch (Exception ex)
            {
                errors.Add(ex);
            }
        }
        return errors;
    }
}

public sealed class SendReceiptHandler : IEventHandler<OrderPaidEvent>
{
    public Task HandleAsync(OrderPaidEvent evt, CancellationToken ct = default)
    {
        Console.WriteLine($"[Receipt] Order={evt.OrderId}, Amount={evt.AmountCents}c");
        return Task.CompletedTask;
    }
}
```

---

## Production Anti-Patterns & Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Mutable Domain Events** | Handler A mutates `evt.amount`, corrupting Handler B | Make events immutable (`@dataclass(frozen=True)` / `sealed record`) |
| **Publishing events before DB commit** | Listeners read stale DB state or act on rolled-back orders | Commit DB transaction first, or use the **Transactional Outbox** |
| **Unbounded recursive event chains** | Handler A emits Event B which emits Event A (stack overflow) | Keep events past-tense facts (`OrderPaid`), avoid cyclic triggers |
| **One failing handler crashes all others** | Analytics bug prevents receipt email from sending | Isolate/catch per-handler errors or dispatch via async worker queue |

---

## Exercises & Interview Follow-Ups

1. **Easy — Naming Domain Events:**
   Why should domain events be named in the **past tense** (`OrderPaid`, `UserRegistered`) rather than imperative (`PayOrder`, `SendReceipt`)?
   <details><summary>Show Solution</summary>
   Commands (`PayOrder`) express an intent that can be rejected or fail. Domain Events (`OrderPaid`) represent **immutable historical facts** that have already occurred in the domain—handlers react to facts, they cannot veto them.
   </details>

2. **Medium — Handler Failure & Transactional Outbox:**
   What happens if `SendReceiptHandler` throws an exception—should `OrderPaid` roll back?
   <details><summary>Show Solution</summary>
   No! Never roll back a confirmed payment because an email server is down. Persist the `Order` state and an `OutboxEvent` row in the **same atomic DB transaction**, then let a background relay worker dispatch handlers with retries and idempotency keys.
   </details>

3. **Hard / Architecture — In-Process Mediator (`MediatR`) vs. Message Broker (Kafka/RabbitMQ):**
   When does an in-process `EventBus` stop being enough, requiring an external broker?
   <details><summary>Show Solution</summary>
   An in-process bus loses queued events if the server process crashes and only reaches handlers inside the same monolith. Move to an external broker (Kafka, RabbitMQ, SQS) when you need **cross-service communication**, **durable replay**, or **independent horizontal scaling** of consumers.
   </details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Domain Events: An In-Process Event Bus With Isolated Handlers](/practice/code/evt41-event-bus/):** handlers subscribe by event type, run in order, cannot break each other, and can be removed.
- **[Domain Events: An Order That Records Its Own Events](/practice/code/evt41-aggregate-events/):** immutable events, an order that records them, and a service that publishes after success.
- **[Mediator: One Handler Per Command and a Behaviour Pipeline](/practice/code/evt41-mediator-pipeline/):** commands go to exactly one handler through a chain of wrapping behaviours.

More practice on the same ideas:

- **[Event Bus](/practice/code/event-bus/):** a small publish/subscribe bus.
- **[Publish-Subscribe Event Bus](/practice/code/observer-event-bus/):** the Observer view of the same idea.
- **[Chat Room Mediator](/practice/code/lld-chat-mediator/):** another mediator exercise.

For more practice, take the full quiz set [Design patterns: Mediator](/practice/quiz/lld-pattern-mediator/) (16 questions).

## What you'd say in two minutes

> "A command says do this and has one handler, and it can be refused. A domain event says this happened, has any number of handlers and cannot be vetoed. I keep the aggregate focused: pay changes the state and records an immutable OrderPaid, and the service publishes the recorded events only after the change succeeded. The bus runs each handler on its own, so a failing email handler cannot stop loyalty points or roll back the payment. In-process events are lost if the process dies, so for side effects that must happen I store the event in the same transaction, an outbox, and relay it."

## One-page cheat sheet

```text
Command  PayOrder   imperative, ONE handler, can be rejected
Event    OrderPaid  past tense, 0..n handlers, immutable fact
Aggregate: change state -> record event (no email/loyalty calls)
Service:   order.pay(); then publish(order.pull_events())   (never before)
Bus:       snapshot of handlers, each in try/except, return the errors
Mediator:  send(command) -> exactly one handler; behaviours wrap the call (first added = outermost)
In-process bus loses events on a crash -> outbox in the same DB transaction
Never: mutate an event in a handler, publish before the change succeeds
```

---

## Check yourself

> [!cheatsheet] Domain Events & In-Process Mediator — Master Cheat Sheet
> ### 1. Commands, Events & Bus Isolation
> - **Command vs Event:** A **Command** (`PayOrder`) is imperative, has **one** handler, and can be rejected. A **Domain Event** (`OrderPaid`) is a past-tense, immutable fact (`@dataclass(frozen=True)` / `sealed record`) with **0..N** handlers that cannot veto it.
> - **Aggregate Recording:** The aggregate mutates its state and appends events to `self.events`; it never calls email, loyalty, or analytics services directly.
> - **Publish After Success:** The application service persists/commits the aggregate change first, *then* pulls and publishes `order.pull_events()`.
> - **Handler Isolation & Outbox:** Wrap each handler in `try/except` so a failing email handler never stops loyalty points or rolls back the payment. For guaranteed delivery across crashes, persist events in a **Transactional Outbox** in the same DB transaction.
>
> ### 2. Design & Interview Checklist
> - [ ] Keep domain events immutable so one handler cannot corrupt data seen by another
> - [ ] Iterate a snapshot of subscribed handlers and isolate exceptions per handler
> - [ ] Use a `Mediator` pipeline (`behaviors` wrapping 1 command handler) for cross-cutting concerns like logging/validation
> - [ ] Move from an in-process bus to Kafka/RabbitMQ when you need cross-service delivery or durable replay

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Domain Events & Mediator Quiz](/practice/quiz/lld-sys-41-02-domain-events-mediator/).

<details>
<summary><strong>1. What is the fundamental difference between a Command and a Domain Event?</strong></summary>

A <strong>Command</strong> (e.g., <code>PayOrder</code>) expresses intent, routes to exactly one handler, and can be rejected. A <strong>Domain Event</strong> (e.g., <code>OrderPaid</code>) records a past-tense fact, broadcasts to zero or more handlers, and cannot be vetoed.
</details>

<details>
<summary><strong>2. Why should an aggregate record events internally instead of publishing them inside <code>order.pay()</code>?</strong></summary>

If the subsequent database save or transaction fails and rolls back, publishing inside <code>pay()</code> would have already notified downstream handlers of a payment that never committed.
</details>

<details>
<summary><strong>3. What should happen if <code>SendReceiptHandler</code> throws an exception when handling <code>OrderPaid</code>?</strong></summary>

The event bus should catch and record the exception for that handler and continue running the remaining handlers (such as loyalty points)—never rolling back the confirmed payment.
</details>

<details>
<summary><strong>4. Why must domain event objects be immutable (<code>@dataclass(frozen=True)</code> / <code>sealed record</code>)?</strong></summary>

Because multiple handlers receive the same event instance; if Handler A mutates a field on the event, Handler B would observe corrupted data.
</details>

<details>
<summary><strong>5. How does a Mediator pipeline differ from an Event Bus?</strong></summary>

A <strong>Mediator</strong> dispatches each command/request to <strong>exactly one</strong> handler (optionally wrapped in cross-cutting pipeline behaviors like validation or logging), whereas an <strong>Event Bus</strong> fans out one event to zero or more subscribers.
</details>

<details>
<summary><strong>6. When is an in-process Event Bus no longer sufficient, requiring a Transactional Outbox or external broker?</strong></summary>

When side effects must survive process crashes (durability), reach separate microservices, or support replay/horizontal scaling—an in-process bus loses queued work if the process dies.
</details>

---

## Summary

- **Commands vs. events:** Commands target one handler and can fail; domain events are immutable past-tense facts fanned out to 0..N handlers.
- **Record then publish:** Aggregates record events during state transitions, and the service publishes them only after the state change succeeds.
- **Fault isolation:** The in-process bus catches errors per handler so one broken listener never aborts others or rolls back the domain change.
- **Durability boundary:** Use a Mediator for single-handler command pipelines and a Transactional Outbox + broker when events must survive crashes or cross service boundaries.

> [!check]
> - I can tell a command from a domain event
> - I can make an aggregate record immutable events instead of calling other services
> - I can publish events only after the state change succeeded
> - I can isolate handlers so one failure does not stop the others
> - I can explain when an outbox is needed instead of an in-process bus

## Go deeper on the site

- [41.1 · Designing for Testability: Fakes, Stubs, Mocks & Clocks](../01-unit-testing-fakes-mocks/README.md): the previous lecture
- [Track 41 overview](../README.md)

## Further reading

- [Martin Fowler: Domain Event](https://martinfowler.com/eaaDev/DomainEvent.html)
- [Refactoring.Guru: the Mediator pattern](https://refactoring.guru/design-patterns/mediator)
- [Python docs: `dataclasses` (`frozen=True` for immutable events)](https://docs.python.org/3/library/dataclasses.html)

## Next

**[Back to the track overview](../README.md)**: pick the next track.
