> **Track:** [25 · Design Patterns, One at a Time](../README.md) · **Part 19 of 30**

# 25.19 · State

<!-- hero: lld -->
**Low-Level Design · Lecture 25.19 · 25 minutes** · Prerequisites: [25.18 · Template Method](../18-template-method/README.md).

> [!sixty]
> 1. **State** puts each mode of an object in its own class and delegates to the current one.
> 2. Each state decides the next state, so transitions live in one place.
> 3. It replaces flag variables and nested `if`s on a status.
> 4. Illegal actions are answered by the state (a message or an error), not by the caller.
> 5. Skip it for two states and one transition; an enum is enough.

> [!TIP]
> **Study pack** · [Design patterns · 19 · PDF](/notes/lld-study-pack/pattern-19-state.pdf)

## Roadmap

State replaces giant `if status == ...` blocks. The object delegates to a **state object**, so each state is a class and each knows the legal moves.

After this lecture you will be able to:

- replace status checks with state objects
- put legal transitions inside each state
- reject an illegal event cleanly
- tell State from Strategy
- say when a transition table is simpler

> [!key] **One class per state, each owning its moves.** The context just delegates.

<!-- play: lld-pattern-selector-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw a `VendingMachine` with `Idle`, `HasMoney` and `Dispensing` states and mark each legal event.


## A puzzle: a turnstile that remembers the coin

A turnstile starts idle. The sequence push, insert, insert, push, push is applied. What does each step answer?

```python
class Idle:
    def insert(self, m):
        m.state = HasCoin()
        return "coin accepted"

    def push(self, m):
        return "insert a coin first"


class HasCoin:
    def insert(self, m):
        return "coin already inside"

    def push(self, m):
        m.state = Idle()
        return "gate opens"


class Machine:
    def __init__(self):
        self.state = Idle()

    def insert(self):
        return self.state.insert(self)

    def push(self):
        return self.state.push(self)


m = Machine()
print([m.push(), m.insert(), m.insert(), m.push(), m.push()])
```

<details>
<summary>Answer</summary>

```text
['insert a coin first', 'coin accepted', 'coin already inside', 'gate opens', 'insert a coin first']
```

The idle state refuses `push` and accepts a coin; the has-coin state refuses a second coin, and `push` opens the gate and returns to idle. The result is `insert a coin first`, `coin accepted`, `coin already inside`, `gate opens`, `insert a coin first`. Each state class answers every action, so there is no flag and no `if` chain in `Machine`.

</details>

---

## 1. Why This Matters: The Interview Trap

"How would you design an order processing system where an order can be created, paid, shipped, or cancelled?" is a classic system modeling interview question.

Junior candidates immediately reach for a status enum and conditional branching:

```csharp
// The Junior Trap: The Exploding If/Else Monolith
public void ShipOrder(Order order, string trackingNumber)
{
    if (order.Status == OrderStatus.New)
        throw new InvalidOperationException("Cannot ship unpaid order.");
    else if (order.Status == OrderStatus.Paid)
    {
        order.TrackingNumber = trackingNumber;
        order.Status = OrderStatus.Shipped;
    }
    else if (order.Status == OrderStatus.Shipped)
        throw new InvalidOperationException("Already shipped.");
    else if (order.Status == OrderStatus.Cancelled)
        throw new InvalidOperationException("Cannot ship cancelled order.");
}
```

Interviewers spot the fatal flaws immediately:
1. **Violation of the Open/Closed Principle:** Adding a new state (e.g., `PartiallyRefunded`, `AwaitingPickup`, `OnHold`) forces you to modify every single method in the `Order` class (`Pay`, `Ship`, `Cancel`, `Refund`, `Return`).
2. **Scattered Invariants:** Business rules governing valid and invalid transitions are fractured across dozens of conditional branches, making bugs like shipping an unpaid order or refunding an already returned item easy to introduce.
3. **High Cyclomatic Complexity:** Methods quickly swell to hundreds of lines with nested conditional checks.

A senior engineer answers with **the State Pattern**:
> "I model each state as an autonomous polymorphic class conforming to an `OrderState` abstraction. The `Order` context delegates its state-dependent operations (`Pay`, `Ship`, `Cancel`) to its current `OrderState` instance. Valid transitions instantiate and set the next state on the context; invalid transitions throw domain exceptions directly. This localizes all rules for a given state within a single class and allows adding new states without modifying existing ones."

### State vs. Strategy vs. Transition Table

Candidates frequently confuse the State and Strategy patterns because their UML class diagrams look identical. Here is the architectural distinction:

| Dimension | State Pattern | Strategy Pattern | Transition Table (Enum / FSM) |
| :--- | :--- | :--- | :--- |
| **Primary Intent** | Alter object behavior as internal state mutates over time. | Interchange interchangeable algorithms or policies. | Validate state graph transitions for passive data models. |
| **Coupling to Context** | **High:** States know the Context and actively mutate the Context's current state. | **Zero / Low:** Strategy executes independently; caller chooses the strategy. | **None:** Context is mutated by an external service or lookup dictionary. |
| **Lifecycle & Transitions** | Dynamic: transitions happen continuously during the entity's lifecycle. | Static: typically set once at initialization (e.g., via DI) and rarely swapped. | Deterministic lookup: `(CurrentState, Trigger) -> NextState`. |
| **Where Logic Lives** | Inside concrete state classes. | Inside concrete strategy classes. | In an external transition matrix or workflow engine. |
| **Failure Mode** | Class explosion if states have trivial or non-existent behavior. | Misused when behavior needs to evolve during runtime. | Anemic domain model if transition actions need complex domain logic. |

---

## 1A. The Visual Story: Problem -> Analogy -> Solution

### The Problem (Why Naive Code Explodes)

Imagine modeling a **Document** (Draft, Moderation, Published) or a **Vending Machine** (Idle, HasCoin, Dispensing, SoldOut). At first, you add a `status` field and a `switch (state)` inside `publish()`. Then you need `edit()`, `reject()`, `archive()`, and `refund()`, and you copy that same `switch (state)` into all six methods. Every time a product manager introduces a new state—like `Scheduled` or `OutOfOrder`—you must open all six methods, add another branch, and pray you didn't miss an invalid transition.

### Real-World Analogy

Think of the **physical buttons on your smartphone**. When the screen is **Unlocked**, pressing the power button locks the screen, and pressing volume adjusts media audio. When the screen is **Locked**, pressing the power button wakes the lock screen, and holding volume might trigger emergency SOS. The *same button* produces completely different behavior depending on the phone's current internal state—and each state knows which state comes next.

### Visual Problem -> Solution Diagram

**Before: Switch Statement Sprawl**

```mermaid
flowchart TD
    Ctx1["Order / Machine"] --> Sw1["pay() switch"]
    Ctx1 --> Sw2["ship() switch"]
    Ctx1 --> Sw3["cancel() switch"]
    Sw1 --> Pain["1 new state breaks all"]
    Sw2 --> Pain
    Sw3 --> Pain
```

**After: State Pattern**

```mermaid
flowchart TD
    Ctx2["Order Context"] -->|Delegates to| StateIface["OrderState Interface"]
    StateIface --> S1["NewOrderState"]
    StateIface --> S2["PaidOrderState"]
    StateIface --> S3["ShippedOrderState"]
    S1 -->|"pay()"| S2
    S2 -->|"ship()"| S3
```

### Applicability & Pattern Relations

**Use State when:**
- An object's behavior changes dramatically depending on its current state, and the number of states grows over time.
- You have giant `switch` or `if/elif` blocks duplicated across multiple methods of a class, checking the same status field.
- Transitions between states follow strict domain rules that are cleaner to co-locate inside dedicated state classes.

**Relations with Other Patterns:**
- **Strategy:** Structurally identical (both delegate to a polymorphic interface), but Strategy implementations are independent and swapped externally, whereas State objects know about each other and trigger transitions.
- **Flyweight:** Stateless state objects (e.g., `NewOrderState` with no instance fields) can be shared as Flyweight singletons across millions of context instances.
- **Bridge:** Both separate abstraction from implementation, but State models dynamic lifecycle transitions rather than independent platform/feature hierarchies.

---

> [!TIP]
> **Hands-on Checkpoint (State Machine):** Replace flag spaghetti with explicit `_IdleState` and `_HasCoinState` objects: [Design Pattern: State Machine Vending Flow](/practice/code/python-pattern-state-vending/).

## 2. Visual Mental Model / Taxonomic Comparison

In the State pattern, the `Order` context holds a reference to an `OrderState`. When a client calls `order.Ship()`, the context delegates to `_state.Ship(this)`.

**Context & State Hierarchy**

```mermaid
flowchart LR
    Order["Order (_state)"] --> BaseState["OrderState"]
    BaseState -.-> NewState["NewOrderState"]
    BaseState -.-> PaidState["PaidOrderState"]
    BaseState -.-> ShippedState["ShippedOrderState"]
    BaseState -.-> CancelledState["CancelledOrderState"]
```

**Order State Transitions & Invalid Guards**

```mermaid
flowchart TD
    NewState["NewOrderState"] -->|"Pay()"| PaidState["PaidOrderState"]
    NewState -->|"Cancel()"| CancelledState["CancelledOrderState (Terminal)"]
    NewState x--x|"Ship() Throws"| ShippedState["ShippedOrderState"]
    PaidState -->|"Ship()"| ShippedState
    PaidState -->|"Cancel() Refund"| CancelledState
    ShippedState x--x|"Cancel() Throws"| CancelledState
```

### Transition Matrix for E-Commerce Order

| Current State | `Pay(amount)` | `Ship(trackingId)` | `Cancel(reason)` |
| :--- | :--- | :--- | :--- |
| **`New`** | Transition to `Paid` | ❌ InvalidOperationException | Transition to `Cancelled` |
| **`Paid`** | ❌ InvalidOperationException | Transition to `Shipped` | Transition to `Cancelled` (Refund) |
| **`Shipped`** | ❌ InvalidOperationException | ❌ InvalidOperationException | ❌ InvalidOperationException |
| **`Cancelled`** | ❌ InvalidOperationException | ❌ InvalidOperationException | ❌ InvalidOperationException |

---

## 3. Code Implementation

The following implementation models an e-commerce order workflow. Notice how:
1. Invalid operations throw explicit domain exceptions caught cleanly by the caller.
2. The `Order` context exposes a package-private/internal `TransitionTo` method used exclusively by state classes.
3. State classes encapsulate domain business rules (e.g., cannot ship unpaid goods; cannot cancel shipped goods).

````carousel
```python
from __future__ import annotations
from abc import ABC, abstractmethod


class InvalidStateTransitionError(Exception):
  """Raised when an operation is invalid for the current order state."""

  pass


class OrderState(ABC):
  """Abstract State contract: defines all operations the context supports."""

  @property
  @abstractmethod
  def name(self) -> str:
    """Friendly state name for telemetry and diagnostics."""
    pass

  @abstractmethod
  def pay(self, order: Order, amount: float) -> None:
    pass

  @abstractmethod
  def ship(self, order: Order, tracking_id: str) -> None:
    pass

  @abstractmethod
  def cancel(self, order: Order, reason: str) -> None:
    pass


class Order:
  """Context: Maintains a reference to concrete state and delegates operations."""

  def __init__(self, order_id: str, total_amount: float) -> None:
    self.order_id: str = order_id
    self.total_amount: float = total_amount
    self._state: OrderState = NewOrderState()

  @property
  def state_name(self) -> str:
    return self._state.name

  def transition_to(self, new_state: OrderState) -> None:
    """State transition hook invoked by concrete states."""
    self._state = new_state

  def pay(self, amount: float) -> None:
    self._state.pay(self, amount)

  def ship(self, tracking_id: str) -> None:
    self._state.ship(self, tracking_id)

  def cancel(self, reason: str) -> None:
    self._state.cancel(self, reason)


class NewOrderState(OrderState):
  """Order has been created but not yet paid."""

  @property
  def name(self) -> str:
    return "New"

  def pay(self, order: Order, amount: float) -> None:
    if amount < order.total_amount:
      raise InvalidStateTransitionError(
          f"Insufficient payment: received ${amount:.2f}, required"
          f" ${order.total_amount:.2f}."
      )
    print(
        f"[Order {order.order_id}] Payment of ${amount:.2f} accepted."
        " Transitioning to Paid."
    )
    order.transition_to(PaidOrderState())

  def ship(self, order: Order, tracking_id: str) -> None:
    raise InvalidStateTransitionError(
        f"Cannot ship order in New state. Order must be paid first."
    )

  def cancel(self, order: Order, reason: str) -> None:
    print(
        f"[Order {order.order_id}] Order cancelled: {reason}. Transitioning to"
        " Cancelled."
    )
    order.transition_to(CancelledOrderState())


class PaidOrderState(OrderState):
  """Order has been paid; awaiting fulfillment or cancellation with refund."""

  @property
  def name(self) -> str:
    return "Paid"

  def pay(self, order: Order, amount: float) -> None:
    raise InvalidStateTransitionError("Order is already paid.")

  def ship(self, order: Order, tracking_id: str) -> None:
    print(
        f"[Order {order.order_id}] Order shipped with tracking {tracking_id}."
        " Transitioning to Shipped."
    )
    order.transition_to(ShippedOrderState())

  def cancel(self, order: Order, reason: str) -> None:
    print(
        f"[Order {order.order_id}] Order cancelled after payment. Refund of"
        f" ${order.total_amount:.2f} issued. Transitioning to Cancelled."
    )
    order.transition_to(CancelledOrderState())


class ShippedOrderState(OrderState):
  """Order has been shipped and is in transit; terminal business state."""

  @property
  def name(self) -> str:
    return "Shipped"

  def pay(self, order: Order, amount: float) -> None:
    raise InvalidStateTransitionError("Order is already paid and shipped.")

  def ship(self, order: Order, tracking_id: str) -> None:
    raise InvalidStateTransitionError("Order is already shipped.")

  def cancel(self, order: Order, reason: str) -> None:
    raise InvalidStateTransitionError(
        "Cannot cancel order in Shipped state. Items are already in transit."
    )


class CancelledOrderState(OrderState):
  """Terminal state: order is closed."""

  @property
  def name(self) -> str:
    return "Cancelled"

  def pay(self, order: Order, amount: float) -> None:
    raise InvalidStateTransitionError(
        "Cannot pay for order in Cancelled state."
    )

  def ship(self, order: Order, tracking_id: str) -> None:
    raise InvalidStateTransitionError(
        "Cannot ship order in Cancelled state."
    )

  def cancel(self, order: Order, reason: str) -> None:
    raise InvalidStateTransitionError("Order is already cancelled.")


# Demonstration
if __name__ == "__main__":
  # Scenario 1: Standard lifecycle with invalid attempts
  order1 = Order("ORD-101", 250.00)
  print(f"[Order {order1.order_id}] Current State: {order1.state_name}")

  try:
    order1.ship("TRK-999")
  except InvalidStateTransitionError as ex:
    print(f"[Order {order1.order_id}] Error: {ex}")

  order1.pay(250.00)
  print(f"[Order {order1.order_id}] Current State: {order1.state_name}")

  try:
    order1.pay(250.00)
  except InvalidStateTransitionError as ex:
    print(f"[Order {order1.order_id}] Error: {ex}")

  order1.ship("TRK-999")
  print(f"[Order {order1.order_id}] Current State: {order1.state_name}")

  try:
    order1.cancel("Customer changed mind")
  except InvalidStateTransitionError as ex:
    print(f"[Order {order1.order_id}] Error: {ex}")

  print()

  # Scenario 2: Cancellation before payment
  order2 = Order("ORD-102", 100.00)
  print(f"[Order {order2.order_id}] Current State: {order2.state_name}")

  order2.cancel("Duplicate order")
  print(f"[Order {order2.order_id}] Current State: {order2.state_name}")

  try:
    order2.pay(100.00)
  except InvalidStateTransitionError as ex:
    print(f"[Order {order2.order_id}] Error: {ex}")
```
<!-- slide -->
```csharp
using System;

// Custom domain exception for invalid state operations
public class InvalidStateTransitionException : InvalidOperationException
{
    public InvalidStateTransitionException(string message) : base(message) { }
}

// Abstract State Interface
public abstract class OrderState
{
    public abstract string Name { get; }
    public abstract void Pay(Order order, decimal amount);
    public abstract void Ship(Order order, string trackingId);
    public abstract void Cancel(Order order, string reason);
}

// Context: Maintains current state reference
public class Order
{
    public string OrderId { get; }
    public decimal TotalAmount { get; }
    private OrderState _state;

    public string StateName => _state.Name;

    public Order(string orderId, decimal totalAmount)
    {
        OrderId = orderId;
        TotalAmount = totalAmount;
        _state = new NewOrderState();
    }

    internal void TransitionTo(OrderState newState)
    {
        _state = newState;
    }

    public void Pay(decimal amount) => _state.Pay(this, amount);
    public void Ship(string trackingId) => _state.Ship(this, trackingId);
    public void Cancel(string reason) => _state.Cancel(this, reason);
}

// Concrete State: New
public class NewOrderState : OrderState
{
    public override string Name => "New";

    public override void Pay(Order order, decimal amount)
    {
        if (amount < order.TotalAmount)
            throw new InvalidStateTransitionException($"Insufficient payment: received ${amount:F2}, required ${order.TotalAmount:F2}.");

        Console.WriteLine($"[Order {order.OrderId}] Payment of ${amount:F2} accepted. Transitioning to Paid.");
        order.TransitionTo(new PaidOrderState());
    }

    public override void Ship(Order order, string trackingId)
    {
        throw new InvalidStateTransitionException("Cannot ship order in New state. Order must be paid first.");
    }

    public override void Cancel(Order order, string reason)
    {
        Console.WriteLine($"[Order {order.OrderId}] Order cancelled: {reason}. Transitioning to Cancelled.");
        order.TransitionTo(new CancelledOrderState());
    }
}

// Concrete State: Paid
public class PaidOrderState : OrderState
{
    public override string Name => "Paid";

    public override void Pay(Order order, decimal amount)
    {
        throw new InvalidStateTransitionException("Order is already paid.");
    }

    public override void Ship(Order order, string trackingId)
    {
        Console.WriteLine($"[Order {order.OrderId}] Order shipped with tracking {trackingId}. Transitioning to Shipped.");
        order.TransitionTo(new ShippedOrderState());
    }

    public override void Cancel(Order order, string reason)
    {
        Console.WriteLine($"[Order {order.OrderId}] Order cancelled after payment. Refund of ${order.TotalAmount:F2} issued. Transitioning to Cancelled.");
        order.TransitionTo(new CancelledOrderState());
    }
}

// Concrete State: Shipped
public class ShippedOrderState : OrderState
{
    public override string Name => "Shipped";

    public override void Pay(Order order, decimal amount)
    {
        throw new InvalidStateTransitionException("Order is already paid and shipped.");
    }

    public override void Ship(Order order, string trackingId)
    {
        throw new InvalidStateTransitionException("Order is already shipped.");
    }

    public override void Cancel(Order order, string reason)
    {
        throw new InvalidStateTransitionException("Cannot cancel order in Shipped state. Items are already in transit.");
    }
}

// Concrete State: Cancelled
public class CancelledOrderState : OrderState
{
    public override string Name => "Cancelled";

    public override void Pay(Order order, decimal amount)
    {
        throw new InvalidStateTransitionException("Cannot pay for order in Cancelled state.");
    }

    public override void Ship(Order order, string trackingId)
    {
        throw new InvalidStateTransitionException("Cannot ship order in Cancelled state.");
    }

    public override void Cancel(Order order, string reason)
    {
        throw new InvalidStateTransitionException("Order is already cancelled.");
    }
}

// Demonstration
public class Program
{
    public static void Main()
    {
        // Scenario 1: Standard lifecycle with invalid attempts
        var order1 = new Order("ORD-101", 250.00m);
        Console.WriteLine($"[Order {order1.OrderId}] Current State: {order1.StateName}");

        try
        {
            order1.Ship("TRK-999");
        }
        catch (InvalidStateTransitionException ex)
        {
            Console.WriteLine($"[Order {order1.OrderId}] Error: {ex.Message}");
        }

        order1.Pay(250.00m);
        Console.WriteLine($"[Order {order1.OrderId}] Current State: {order1.StateName}");

        try
        {
            order1.Pay(250.00m);
        }
        catch (InvalidStateTransitionException ex)
        {
            Console.WriteLine($"[Order {order1.OrderId}] Error: {ex.Message}");
        }

        order1.Ship("TRK-999");
        Console.WriteLine($"[Order {order1.OrderId}] Current State: {order1.StateName}");

        try
        {
            order1.Cancel("Customer changed mind");
        }
        catch (InvalidStateTransitionException ex)
        {
            Console.WriteLine($"[Order {order1.OrderId}] Error: {ex.Message}");
        }

        Console.WriteLine();

        // Scenario 2: Cancellation before payment
        var order2 = new Order("ORD-102", 100.00m);
        Console.WriteLine($"[Order {order2.OrderId}] Current State: {order2.StateName}");

        order2.Cancel("Duplicate order");
        Console.WriteLine($"[Order {order2.OrderId}] Current State: {order2.StateName}");

        try
        {
            order2.Pay(100.00m);
        }
        catch (InvalidStateTransitionException ex)
        {
            Console.WriteLine($"[Order {order2.OrderId}] Error: {ex.Message}");
        }
    }
}
```
````

**Expected Output (Both Languages):**

```text
[Order ORD-101] Current State: New
[Order ORD-101] Error: Cannot ship order in New state. Order must be paid first.
[Order ORD-101] Payment of $250.00 accepted. Transitioning to Paid.
[Order ORD-101] Current State: Paid
[Order ORD-101] Error: Order is already paid.
[Order ORD-101] Order shipped with tracking TRK-999. Transitioning to Shipped.
[Order ORD-101] Current State: Shipped
[Order ORD-101] Error: Cannot cancel order in Shipped state. Items are already in transit.

[Order ORD-102] Current State: New
[Order ORD-102] Order cancelled: Duplicate order. Transitioning to Cancelled.
[Order ORD-102] Current State: Cancelled
[Order ORD-102] Error: Cannot pay for order in Cancelled state.
```

---

## 3A. Where It Is Used, Why It Exists & Progressive Buildup

### Where It Is Used (Real-World Systems & LLD Interviews)

| Domain / Ecosystem | Concrete Real-World Usage | LLD Interview Problem Where You Use It |
| :--- | :--- | :--- |
| **.NET / C#** | `System.Threading.Tasks.TaskStatus`, EF Core `EntityState` (`Added`, `Modified`, `Deleted`), `Stateless` workflow library, Polly `CircuitBreakerState` | Vending Machine / ATM Controller |
| **Python** | `asyncio.Future` (`PENDING` / `CANCELLED` / `FINISHED`), `inspect.getgeneratorstate()`, `django-fsm` model transitions | E-Commerce Order Lifecycle (`New` $\to$ `Paid` $\to$ `Shipped`) |
| **Go** | `net/http` `ConnState` (`StateNew`, `StateActive`, `StateIdle`, `StateClosed`), `gobreaker` Circuit Breaker, Raft node roles (`Follower`, `Candidate`, `Leader`) | Distributed Circuit Breaker (`Closed` / `Open` / `HalfOpen`) |
| **TypeScript / Node.js** | XState finite state machines, WebSocket `readyState` (`CONNECTING`, `OPEN`, `CLOSING`, `CLOSED`), Promise states (`pending`, `fulfilled`, `rejected`) | Document Approval / Elevator / Traffic Light Controller |

### Why It Is Used — The Step-by-Step Buildup (Before -> Pain -> Pattern)

#### Stage 0: Naive Code (String/Enum Flags + `if/elif` Everywhere)
Consider a backend **Circuit Breaker** protecting a payment gateway:

```python
class NaiveCircuitBreaker:
  def __init__(self, failure_threshold: int = 3) -> None:
    self.state = "CLOSED"
    self.failures = 0
    self.threshold = failure_threshold

  def allow_request(self) -> bool:
    if self.state == "CLOSED":
      return True
    elif self.state == "OPEN":
      return False
    return False

  def record_failure(self) -> None:
    if self.state == "CLOSED":
      self.failures += 1
      if self.failures >= self.threshold:
        self.state = "OPEN"
```

#### What Breaks as Requirements Grow
- **Requirement 2 arrives ("Add a `HALF_OPEN` state after a cooldown period that allows exactly 1 probe request, transitioning to `CLOSED` on success or back to `OPEN` on failure"):** Now you must edit `allow_request()`, `record_success()`, `record_failure()`, and add a `tick()` method—each with another `elif self.state == "HALF_OPEN":` branch. Forgetting one branch in `record_success()` leaves the breaker stuck in `HALF_OPEN` forever.
- **Requirement 3 arrives ("Add a `FORCED_OPEN` maintenance state where automatic cooldowns must NOT transition to `HALF_OPEN`"):** Every conditional matrix across 5 methods grows quadratically ($N \text{ states} \times M \text{ operations}$).

#### Step-by-Step Refactoring into State
1. **Define a `BreakerState` contract:** Expose `allow_request(ctx)`, `on_success(ctx)`, and `on_failure(ctx)`.
2. **Isolate each state's rules into its own class:** `ClosedState`, `OpenState`, `HalfOpenState`, and `ForcedOpenState` each own only their valid behavior and outgoing transitions.
3. **Delegate from the Context:** `CircuitBreaker` holds `_state` and delegates every call to `self._state.<op>(self)`. Adding `ForcedOpenState` requires zero edits to `ClosedState` or `HalfOpenState`.

### Progressive Real-World Examples

#### Example A (Simple Core): Document Editorial Workflow
```python
from __future__ import annotations
from abc import ABC, abstractmethod


class DocState(ABC):
  @abstractmethod
  def edit(self, doc: Document, text: str) -> None: ...
  @abstractmethod
  def submit(self, doc: Document) -> None: ...
  @abstractmethod
  def approve(self, doc: Document) -> None: ...


class Document:
  def __init__(self) -> None:
    self.content = ""
    self.state: DocState = DraftState()

  def edit(self, text: str) -> None: self.state.edit(self, text)
  def submit(self) -> None: self.state.submit(self)
  def approve(self) -> None: self.state.approve(self)


class DraftState(DocState):
  def edit(self, doc: Document, text: str) -> None: doc.content = text
  def submit(self, doc: Document) -> None: doc.state = ReviewState()
  def approve(self, doc: Document) -> None: raise RuntimeError("Submit before approving")


class ReviewState(DocState):
  def edit(self, doc: Document, text: str) -> None: raise RuntimeError("Locked in review")
  def submit(self, doc: Document) -> None: raise RuntimeError("Already in review")
  def approve(self, doc: Document) -> None: doc.state = PublishedState()


class PublishedState(DocState):
  def edit(self, doc: Document, text: str) -> None: raise RuntimeError("Published docs are immutable")
  def submit(self, doc: Document) -> None: raise RuntimeError("Already published")
  def approve(self, doc: Document) -> None: raise RuntimeError("Already published")


doc = Document()
doc.edit("v1")
doc.submit()
doc.approve()
assert isinstance(doc.state, PublishedState) and doc.content == "v1"
```

#### Example B (Production Backend): Resilience Circuit Breaker
In microservices, a Circuit Breaker prevents cascading failures when a downstream dependency degrades:

```python
from __future__ import annotations
from abc import ABC, abstractmethod


class BreakerState(ABC):
  @abstractmethod
  def allow_request(self, cb: CircuitBreaker) -> bool: ...
  @abstractmethod
  def on_success(self, cb: CircuitBreaker) -> None: ...
  @abstractmethod
  def on_failure(self, cb: CircuitBreaker) -> None: ...


class ClosedState(BreakerState):
  def allow_request(self, cb: CircuitBreaker) -> bool: return True

  def on_success(self, cb: CircuitBreaker) -> None: cb.failures = 0

  def on_failure(self, cb: CircuitBreaker) -> None:
    cb.failures += 1
    if cb.failures >= cb.failure_threshold:
      cb.transition_to(OpenState())


class OpenState(BreakerState):
  def allow_request(self, cb: CircuitBreaker) -> bool:
    if cb.cooldown_elapsed:
      cb.transition_to(HalfOpenState())
      return True
    return False

  def on_success(self, cb: CircuitBreaker) -> None: pass
  def on_failure(self, cb: CircuitBreaker) -> None: pass


class HalfOpenState(BreakerState):
  def allow_request(self, cb: CircuitBreaker) -> bool: return True

  def on_success(self, cb: CircuitBreaker) -> None:
    cb.failures = 0
    cb.transition_to(ClosedState())

  def on_failure(self, cb: CircuitBreaker) -> None:
    cb.transition_to(OpenState())


class CircuitBreaker:
  def __init__(self, failure_threshold: int = 2) -> None:
    self.failure_threshold = failure_threshold
    self.failures = 0
    self.cooldown_elapsed = False
    self._state: BreakerState = ClosedState()

  def transition_to(self, state: BreakerState) -> None:
    self._state = state

  def allow_request(self) -> bool: return self._state.allow_request(self)
  def on_success(self) -> None: self._state.on_success(self)
  def on_failure(self) -> None: self._state.on_failure(self)


cb = CircuitBreaker(failure_threshold=2)
cb.on_failure()
cb.on_failure()
assert not cb.allow_request()  # Open blocks traffic
cb.cooldown_elapsed = True
assert cb.allow_request()      # Transitions to HalfOpen and allows probe
cb.on_success()
assert isinstance(cb._state, ClosedState)
```

#### Example C (Classic LLD Interview Problem): Vending Machine
The Vending Machine is one of the most frequently asked State pattern LLD interview problems because every action (`insert_coin`, `select_item`, `dispense`, `eject`) behaves differently depending on the current state:

```python
from __future__ import annotations
from abc import ABC, abstractmethod


class VendingState(ABC):
  @abstractmethod
  def insert_coin(self, vm: VendingMachine, amount: int) -> None: ...
  @abstractmethod
  def select_item(self, vm: VendingMachine, price: int) -> str: ...
  @abstractmethod
  def eject_coin(self, vm: VendingMachine) -> int: ...


class IdleState(VendingState):
  def insert_coin(self, vm: VendingMachine, amount: int) -> None:
    vm.balance += amount
    vm.state = HasMoneyState()

  def select_item(self, vm: VendingMachine, price: int) -> str:
    raise RuntimeError("Insert coin first")

  def eject_coin(self, vm: VendingMachine) -> int:
    return 0


class HasMoneyState(VendingState):
  def insert_coin(self, vm: VendingMachine, amount: int) -> None:
    vm.balance += amount

  def select_item(self, vm: VendingMachine, price: int) -> str:
    if vm.balance < price:
      raise RuntimeError("Insufficient balance")
    if vm.stock <= 0:
      vm.state = SoldOutState()
      raise RuntimeError("Out of stock")
    vm.balance -= price
    vm.stock -= 1
    vm.state = IdleState() if vm.stock > 0 else SoldOutState()
    return "DISPENSED"

  def eject_coin(self, vm: VendingMachine) -> int:
    refund, vm.balance = vm.balance, 0
    vm.state = IdleState()
    return refund


class SoldOutState(VendingState):
  def insert_coin(self, vm: VendingMachine, amount: int) -> None:
    raise RuntimeError("Machine sold out")

  def select_item(self, vm: VendingMachine, price: int) -> str:
    raise RuntimeError("Machine sold out")

  def eject_coin(self, vm: VendingMachine) -> int:
    return 0


class VendingMachine:
  def __init__(self, stock: int = 1) -> None:
    self.stock = stock
    self.balance = 0
    self.state: VendingState = IdleState() if stock > 0 else SoldOutState()

  def insert_coin(self, amount: int) -> None: self.state.insert_coin(self, amount)
  def select_item(self, price: int) -> str: return self.state.select_item(self, price)
  def eject_coin(self) -> int: return self.state.eject_coin(self)


vm = VendingMachine(stock=1)
vm.insert_coin(5)
assert vm.select_item(5) == "DISPENSED"
assert isinstance(vm.state, SoldOutState)
```

---

## 4. Where You Already Use It

State machines and stateful objects are foundational across modern backend frameworks:

- **In .NET / C#:**
  - `System.Threading.Tasks.Task`: An async task transitions through discrete states: `Created` $\to$ `WaitingForActivation` $\to$ `WaitingToRun` $\to$ `Running` $\to$ `RanToCompletion` (or `Faulted` / `Canceled`). Methods like `.Start()` or `.Wait()` exhibit radically different behavior depending on the current task state.
  - **Entity Framework Core (`EntityEntry.State`):** EF Core tracks every entity via an `EntityState` (`Detached`, `Unchanged`, `Deleted`, `Modified`, `Added`). Calling `DbContext.SaveChanges()` invokes completely different SQL generation logic (`INSERT`, `UPDATE`, `DELETE`, or no-op) based on that state.
  - **Stateless library (`Stateless` NuGet):** The de facto standard library in .NET for creating hierarchical state machines in business workflows.

- **In Python:**
  - `asyncio.Future` and `Task`: A future begins in `PENDING`, transitions to `CANCELLED` or `FINISHED`. Calling `.result()` or `.set_result()` behaves according to the internal state (e.g., calling `.set_result()` on a finished future raises `InvalidStateError`).
  - **Generator States (`inspect.getgeneratorstate`):** A generator transitions through `GEN_CREATED`, `GEN_RUNNING`, `GEN_SUSPENDED`, and `GEN_CLOSED`. Yielding pauses execution, while `StopIteration` transitions it permanently to `GEN_CLOSED`.
  - **Django FSM (`django-fsm`):** Widely used in Python production backends to turn Django model status fields into formal finite state machines with transition decorators and authorization guards.

---

## 5. Pitfalls and When Not to Use It

1. **State Explosion for Anemic Workflows:**
   - If your entity has 10 states but each state has *no distinct behavior* (it is purely a status tag saved in a database column for UI display), creating 10 individual classes is pure overengineering.
   - *Fix:* Use an enum with a static dictionary or state transition table `IDictionary<(State, Trigger), State>`. Use the State pattern only when state changes *behavior*, not just data.

2. **Database Persistence Impedance Mismatch:**
   - Concrete state classes are in-memory objects. Relational databases store strings or integers (`status = 'PAID'`). Reconstructing an entity from EF Core or SQLAlchemy requires a factory or mapping layer to re-hydrate the correct `OrderState` subclass.
   - *Fix:* Store an enum or string in the database column, and use a factory method (`OrderStateFactory.Create(order.Status)`) in the entity constructor or ORM post-load hook to instantiate the matching state instance.

3. **Concurrency and Race Conditions:**
   - In distributed backend services, two concurrent HTTP requests might attempt to transition an order at the same microsecond (e.g., payment webhook arrives while the user clicks cancel). If transitions are not guarded by optimistic concurrency checks (e.g., `row_version` or database transactions with `SELECT ... FOR UPDATE`), double-transitions will occur.
   - *Fix:* Combine the in-memory State pattern with database optimistic concurrency tokens (`xmin` in PostgreSQL, `RowVersion` / `[Timestamp]` in EF Core).

4. **Circular Reference Memory Leaks:**
   - In the classic GoF implementation, `Order` references `OrderState`, and `OrderState` receives `Order` in every method call. If state objects retain persistent references to the `Order` context inside instance fields, circular reference cycles can complicate garbage collection in languages without generational cycle collectors.
   - *Fix:* Pass `Order` as a method argument (`state.Ship(order)`), rather than storing `Order` as a persistent field inside `OrderState`. Keep state instances stateless or singletons if possible.

---

## 6. Exercises & Practical Drills

### Drill 1: Identify the Anti-Pattern
Examine the following class:
```csharp
public class VendingMachine
{
    public string State = "IDLE"; // "IDLE", "HAS_MONEY", "DISPENSING", "SOLD_OUT"

    public void InsertCoin(decimal amount)
    {
        if (State == "IDLE") { State = "HAS_MONEY"; }
        else if (State == "HAS_MONEY") { /* add money */ }
        else if (State == "DISPENSING") { throw new Exception("Wait for dispense"); }
        else if (State == "SOLD_OUT") { throw new Exception("Sold out"); }
    }
}
```
What happens when you need to add an `EJECT_MONEY` action or a `MAINTENANCE_MODE` state?

<details>
<summary>Answer</summary>

**Failure Modes:**
1. Every new action (`EjectCoin`, `SelectProduct`, `Restock`) requires adding another method containing a massive `if (State == ...)` branch for all existing states.
2. Every new state (`MAINTENANCE_MODE`) requires finding and updating every existing action method across the class.
3. Stringly-typed state (`"IDLE"`) is vulnerable to typos (`"Idle"`, `"HAS_MOENY"`), producing silent runtime bugs without compiler warnings.

**Remediation:**
Introduce an abstract `VendingMachineState` with methods `InsertCoin()`, `EjectCoin()`, `SelectProduct()`, `Dispense()`. Create concrete classes: `IdleState`, `HasMoneyState`, `DispensingState`, `SoldOutState`, `MaintenanceState`. The machine simply delegates to `_state.InsertCoin(this, amount)`.
</details>

### Drill 2: Stateless Singletons vs. Allocating States
In our `Order` implementation, each transition allocates a new state object: `order.TransitionTo(new PaidOrderState())`. Under high throughput (100,000 orders/sec), this triggers high GC allocation pressure. How can you optimize the State pattern to allocate zero objects during transitions?

<details>
<summary>Answer</summary>

If concrete state classes hold **no instance fields** (they only contain transition logic and operate solely on parameters passed through `Order`), they are completely **stateless**.

You can declare state instances as static singletons:
```csharp
public static class OrderStates
{
    public static readonly OrderState New = new NewOrderState();
    public static readonly OrderState Paid = new PaidOrderState();
    public static readonly OrderState Shipped = new ShippedOrderState();
    public static readonly OrderState Cancelled = new CancelledOrderState();
}

// In transitions:
order.TransitionTo(OrderStates.Paid);
```
In Python:
```python
class OrderStates:
  NEW = NewOrderState()
  PAID = PaidOrderState()
  SHIPPED = ShippedOrderState()
  CANCELLED = CancelledOrderState()


# In transitions:
order.transition_to(OrderStates.PAID)
```
This reduces heap allocations during state transitions to **zero**, entirely eliminating GC pressure.
</details>

---

## 7. Interview Questions & Model Answers

<details>
<summary><strong>1. What is the State pattern? [BASIC]</strong></summary>

The State pattern is a behavioral design pattern that allows an object to alter its behavior when its internal state changes, appearing to the caller as though the object changed its class.

Instead of using massive `switch` or `if/else` statements that check flags on every method invocation, the context object delegates all state-dependent behavior to an instance of a concrete state class conforming to a common state interface. When a state transition occurs, the context swaps its current state object for another. This satisfies the Open/Closed Principle by encapsulating state-specific rules and transition logic inside dedicated, cohesive classes.

</details>

<details>
<summary><strong>2. What is the difference between State and Strategy? [BASIC]</strong></summary>

While State and Strategy share virtually identical UML class diagrams, their architectural intent and coupling are fundamentally different:

1. **Intent & Dynamic Mutation:** The **State pattern** models an object whose behavior changes dynamically over time as its internal state progresses through a lifecycle (e.g., an Order transitioning from `New` $\to$ `Paid` $\to$ `Shipped`). The **Strategy pattern** encapsulates interchangeable algorithms or policies (e.g., `CreditCardPayment` vs. `PayPalPayment`), and the strategy chosen at construction rarely changes during the object's lifetime.
2. **Awareness of Context & Other Options:** State classes are tightly coupled to the Context; they accept the context as a parameter and actively invoke `context.TransitionTo(nextState)`. They know about other states in the transition graph. In contrast, Strategy classes are completely decoupled: a strategy does not know about other strategies or drive changes on the context; it simply executes its algorithm and returns a result.

</details>

<details>
<summary><strong>3. How would you model order status changes? [SCENARIO]</strong></summary>

I evaluate order status changes based on whether the states have behavior or are passive data:

1. **If states drive distinct domain behavior:** I model it using the State pattern. I create an abstract `OrderState` with operations like `Pay(amount)`, `Ship(trackingNumber)`, and `Cancel(reason)`. Concrete classes—`NewOrderState`, `PaidOrderState`, `ShippedOrderState`, and `CancelledOrderState`—implement valid transitions and throw domain exceptions (such as `InvalidStateTransitionException` or `InvalidOperationException`) on illegal transitions (e.g., shipping an unpaid order or cancelling a shipped order).
2. **If states are passive data persisted to a database:** I model it as an enum with an immutable state transition table `Dictionary<(OrderStatus, OrderTrigger), OrderStatus>`. This avoids class bloat when states contain no distinct logic beyond validation guards.
3. **Persistence & Concurrency:** In production, I combine this with optimistic concurrency control (a database version timestamp) so concurrent requests cannot execute conflicting state transitions simultaneously.

</details>

<details>
<summary><strong>4. How would you model order statuses with rules like "cannot cancel after shipping"? [SCENARIO]</strong></summary>

One state class per status exposing only the allowed operations; `Shipped.cancel()` raises/returns an error while `Paid.cancel()` transitions to `Cancelled`. The rules sit with the state they belong to.

</details>

<details>
<summary><strong>5. When is a State class hierarchy overkill? [TRICKY]</strong></summary>

With 3–4 states and simple transitions, an enum plus a transition table (`dict[(state, event)] -> state`) is shorter and easier to audit. Use classes when behaviour per state is rich.

</details>

<details>
<summary><strong>6. Who owns the transition logic: the context or the states? [SCENARIO]</strong></summary>

Typically the states (they return or set the next state), keeping the context small. A transition table is an alternative that centralises it.

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[State: A Turnstile Whose Behaviour Lives in State Objects](/practice/code/state-turnstile-objects/):** each state is its own class that decides what a coin and a push mean; the turnstile just forwards the call.
- **[State: Check a Transition Table for Dead and Unreachable States](/practice/code/state-machine-checker/):** write the pure function that audits a transition table for unreachable, dead-end and undefined states.
- **[State: A Connection Lifecycle With Enter and Exit Hooks](/practice/code/state-connection-lifecycle/):** a table-driven machine that rejects illegal events, calls exit then enter hooks, and keeps a history.

More practice on the same ideas:

- **[Design Pattern: State Machine Vending Flow](/practice/code/python-pattern-state-vending/):** states as objects for a vending flow.
- **[Media Player States](/practice/code/lld-media-player-state/):** behaviour per player state.
- **[Order State Machine](/practice/code/lld-order-state-machine/):** legal order transitions.
- **[Elevator Car as a State Machine](/practice/code/elevator-state-machine/):** a car that changes state.

For more practice, take the full quiz set [Design patterns: State](/practice/quiz/lld-pattern-state/) (16 questions).

---

## Try it

Run this: each state knows its own legal transitions, illegal ones fail loudly. Then redraw it in [LLD Studio](/tools/lld-studio/); the [track hub](../README.md) has the pattern-choice drills.

```python
class Draft:
    def submit(self): return Review()
class Review:
    def submit(self): raise RuntimeError("already submitted")
    def approve(self): return Published()
class Published: pass

state = Draft().submit()
assert isinstance(state, Review)
state = state.approve()
assert isinstance(state, Published)
try: Review().submit()
except RuntimeError: pass
else: raise AssertionError
```

---

## What you'd say in two minutes

> "State lets an object change behaviour when its state changes by delegating to a state object, so a long `if status == ...` becomes one class per state. Each state knows which events are legal and which state comes next, and illegal events are rejected. For a small machine I may use a table of transitions instead."

## One-page cheat sheet

```text
STATE  Context.state -> IState { handle() } ; state objects trigger transitions
Replace: status enum + switch/if in every method
Each state: allowed actions + next state (the state machine lives in the classes)
State knows siblings (transitions) | Strategy doesn't
Simple machines: table-driven dict[(state, event)] -> next is enough
Order lifecycle: Draft -> Paid -> Shipped -> Delivered | Cancelled
Test: illegal transitions throw, every state has a test
```

---

> [!cheatsheet] State — Master Cheat Sheet
> ### 1. Core Structure
> - **Context:** Holds `_state: IState` plus domain data (`items`, `total`) and delegates operations to `_state`.
> - **State Classes:** One class per state implementing allowed actions, rejecting illegal events loudly, and triggering transitions.
> - **Transition Table Alternative:** For simple lifecycles without rich per-state behavior, `dict[(state, event)] -> next_state` keeps the graph centralized and auditable.
>
> ### 2. State vs. Strategy
> - **State:** States know their valid successor states and drive transitions internally; models an object's lifecycle.
> - **Strategy:** Caller/DI picks the algorithm externally; strategies are unaware of each other.
>
> ### 3. Reliability & Testing Checklist
> - [ ] Keep domain data on the Context (not inside transient state objects) so data survives transitions
> - [ ] Fire `on_exit()` on the old state before switching, then `on_enter()` on the new state (never on rejected events)
> - [ ] Audit transition tables for unreachable states and non-terminal dead-end sinks
> - [ ] Write unit tests for both legal transitions and every illegal `(state, event)` pair

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question State Quiz](/practice/quiz/lld-dp-19-state/).

<details>
<summary><strong>1. What code smell does the State pattern eliminate?</strong></summary>

Sprawling `if status == ...` or `switch (state)` blocks duplicated across every method of a stateful entity.
</details>

<details>
<summary><strong>2. How does State differ from Strategy if both use a Context delegating to an interface?</strong></summary>

In Strategy, the caller selects the algorithm and strategies don't know about one another. In State, states know their valid successor states and transition between them as events occur.
</details>

<details>
<summary><strong>3. Where should domain data (like order items or balance) live in the State pattern?</strong></summary>

On the **Context** object, so domain state is preserved across state transitions and stateless state objects can even be shared as singletons.
</details>

<details>
<summary><strong>4. When is a transition table better than separate State classes?</strong></summary>

When states only differ in valid `(state, event) -> next_state` transitions and don't have complex per-state behavior across multiple methods.
</details>

<details>
<summary><strong>5. In what order should <code>on_exit</code> and <code>on_enter</code> hooks fire during a valid transition from A to B?</strong></summary>

Run `A.on_exit()`, update the current state to `B`, and then run `B.on_enter()`. If the event is illegal, neither hook fires.
</details>

<details>
<summary><strong>6. What two bugs does auditing a transition table catch?</strong></summary>

**Unreachable states** (no path from the initial state) and **non-terminal dead-end states** (no outgoing transitions despite not being a terminal state).
</details>

---

## Summary

- **One class per state:** Replace repeated `if status == ...` checks by delegating from a Context to state objects that own their legal actions and transitions.
- **Fail loudly on illegal events:** Every state explicitly rejects invalid operations instead of silently corrupting entity state.
- **Use tables for simple graphs:** A `(state, event) -> next_state` table is simpler when per-state behavior is minimal, and can be statically audited for dead ends.
- **Test the matrix:** Verify every legal transition, hook order (`exit` then `enter`), and illegal event rejection.

---

## Check yourself

> [!check]
> - I can replace status checks with state objects
> - I can put legal transitions inside each state
> - I can reject an illegal event cleanly
> - I can tell State from Strategy
> - I can say when a transition table is simpler

## Go deeper on the site

- [25.18 · Template Method](../18-template-method/README.md): the previous lecture
- [25.20 · Chain of Responsibility and the Middleware Pipeline](../20-chain-of-responsibility-and-middleware/README.md): the next lecture
- [Track 25 overview](../README.md)

## Further reading

- Gamma, E., Helm, R., Johnson, R., & Vlissides, J. (1994). *Design Patterns: Elements of Reusable Object-Oriented Software*. Addison-Wesley (The State Pattern, pp. 305–313).
- [Microsoft Learn: State Machine in .NET Workflows](https://learn.microsoft.com/en-us/dotnet/framework/windows-workflow-foundation/state-machine-workflows)
- [Stateless Library (.NET State Machines)](https://github.com/dotnet-state-machine/stateless)
- [Refactoring.Guru: State Pattern](https://refactoring.guru/design-patterns/state)
- [Martin Fowler: State Machine Design Pattern](https://martinfowler.com/books/dsl.html)


## Next

**[25.20 · Chain of Responsibility and the Middleware Pipeline](../20-chain-of-responsibility-and-middleware/README.md)**: passing a request along a line of handlers.
