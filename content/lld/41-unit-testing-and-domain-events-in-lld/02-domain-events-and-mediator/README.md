> **Track:** [41 · Unit Testing & Domain Events](../README.md) · **Part 2 of 2**

# 41.2 · Domain Events & In-Process Mediator

> **Prerequisites:** [41.1 · Designing for Testability](../01-unit-testing-fakes-mocks/README.md)  
> **Reading time:** ~25 minutes

> [!NOTE]
> **In one line:** Instead of `OrderService` directly calling `EmailService`, `LoyaltyService`, and `AnalyticsService`, emit an **`OrderPaid` Domain Event** through an **in-process EventBus/Mediator**.

```mermaid
flowchart LR
    ORD["OrderService.pay()"] -->|"publish(OrderPaid)"| BUS["InProcessEventBus"]
    BUS --> H1["SendReceiptHandler"]
    BUS --> H2["AwardPointsHandler"]
    BUS --> H3["AuditLogHandler"]
```

## Python Implementation

```python
from collections import defaultdict
from dataclasses import dataclass
from typing import Callable, Type


@dataclass(frozen=True)
class OrderPaid:
    order_id: str
    amount_cents: int


class EventBus:
    def __init__(self) -> None:
        self._handlers: dict[Type[object], list[Callable[[object], None]]] = defaultdict(list)

    def subscribe(self, event_type: Type[object], handler: Callable[[object], None]) -> None:
        self._handlers[event_type].append(handler)

    def publish(self, event: object) -> None:
        for h in self._handlers.get(type(event), []):
            h(event)


if __name__ == "__main__":
    bus = EventBus()
    bus.subscribe(OrderPaid, lambda e: print(f"Receipt for {e.order_id}"))
    bus.publish(OrderPaid("ORD-99", 4900))
```

## C# Implementation

```csharp
using System;
using System.Collections.Generic;

public sealed record OrderPaidEvent(string OrderId, int AmountCents);

public sealed class InProcessEventBus
{
    private readonly Dictionary<Type, List<Action<object>>> _handlers = new();
    public void Subscribe<T>(Action<T> handler)
    {
        if (!_handlers.TryGetValue(typeof(T), out var list)) _handlers[typeof(T)] = list = new();
        list.Add(e => handler((T)e));
    }
    public void Publish<T>(T evt) where T : notnull
    {
        if (_handlers.TryGetValue(typeof(T), out var list))
            foreach (var h in list) h(evt);
    }
}
```

## Interview Follow-Ups
1. **What happens if `SendReceiptHandler` throws an exception—should `OrderPaid` roll back?**
   <details><summary>Show Answer</summary>Keep side-effect handlers decoupled via the **Transactional Outbox** pattern: persist the `Order` + `OutboxEvent` in one DB transaction, then dispatch handlers asynchronously.</details>

---

**Back to track:** [41 · Unit Testing & Domain Events](../README.md)
