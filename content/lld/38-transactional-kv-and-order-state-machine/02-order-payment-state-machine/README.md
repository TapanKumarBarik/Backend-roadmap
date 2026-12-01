> **Track:** [38 · Transactional Key-Value Store & Order State Machine](../README.md) · **Part 2 of 2**

# 38.2 · Order & Payment State Machine

> **Prerequisites:** [08 · Behavioral I (State)](../08-behavioral-patterns-i/README.md)  
> **Reading time:** ~25 minutes

> [!NOTE]
> **In one line:** Enforce legal e-commerce lifecycle transitions (`CREATED -> PAID -> SHIPPED -> REFUNDED`) using an explicit **Transition Table / State Pattern** so invalid jumps (like `SHIPPED -> CREATED`) fail fast.

```mermaid
stateDiagram-v2
    [*] --> CREATED
    CREATED --> PAID: pay()
    CREATED --> CANCELLED: cancel()
    PAID --> SHIPPED: ship()
    PAID --> REFUNDED: refund()
    SHIPPED --> DELIVERED: deliver()
```

## Python Implementation

```python
from __future__ import annotations
from enum import Enum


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


class Order:
    def __init__(self, order_id: str) -> None:
        self.order_id = order_id
        self.state = OrderState.CREATED

    def apply(self, event: OrderEvent) -> OrderState:
        key = (self.state, event)
        if key not in TRANSITIONS:
            raise ValueError(f"Illegal transition: {self.state.value} + {event.value}")
        self.state = TRANSITIONS[key]
        return self.state


if __name__ == "__main__":
    o = Order("ORD-1")
    o.apply(OrderEvent.PAY)
    o.apply(OrderEvent.SHIP)
    print(o.state)
```

## C# Implementation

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

    public OrderStatus Status { get; private set; } = OrderStatus.Created;

    public OrderStatus Apply(OrderTrigger trigger)
    {
        if (!Map.TryGetValue((Status, trigger), out var next))
            throw new InvalidOperationException($"Illegal: {Status} -> {trigger}");
        Status = next;
        return Status;
    }
}
```

## Interview Follow-Ups
1. **When should you upgrade from a transition dictionary to full State classes?**
   <details><summary>Show Answer</summary>When each state carries distinct side effects, guard conditions, or state-specific data (e.g., `PaidState` holding `payment_id` and `refund()` logic).</details>

---

**Back to track:** [38 · Transactional Key-Value Store & Order State Machine](../README.md)
