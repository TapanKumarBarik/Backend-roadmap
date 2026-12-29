> **Track:** [25 · Design Patterns, One at a Time](../README.md) · **Part 16 of 30**

# 25.16 · Observer (Events, Delegates and Callbacks)

<!-- hero: lld -->
**Low-Level Design · Lecture 25.16 · 25 minutes** · Prerequisites: [25.15 · Strategy](../15-strategy/README.md).

> [!sixty]
> 1. **Observer** lets a subject notify any number of subscribers without knowing who they are.
> 2. Return an unsubscribe handle from `subscribe`.
> 3. Iterate over a **copy** of the subscriber list so a callback can unsubscribe safely.
> 4. Callbacks run synchronously by default: a slow one blocks the rest.
> 5. Forgotten subscriptions leak memory; always unsubscribe.

> [!TIP]
> **Study pack** · [Design patterns · 16 · PDF](/notes/lld-study-pack/pattern-16-observer.pdf)

## Roadmap

Observer lets a subject notify any number of subscribers without knowing who they are. It is the basis of events, UI bindings and pub/sub. The interview traps are a slow or failing subscriber and a subscriber that unsubscribes mid-notify.

After this lecture you will be able to:

- write subscribe, unsubscribe and notify
- iterate over a copy while notifying
- isolate a failing subscriber
- tell Observer from pub/sub with a broker
- avoid memory leaks from forgotten subscriptions

> [!key] **The subject knows only an interface.** Notify a copy of the list and never let one subscriber stop the rest.

<!-- play: lld-pattern-selector-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `Stock` notifying `Alert` and `Chart` and mark what happens if one raises.


## A puzzle: the callback that unsubscribed itself

Two subscribers listen to a bus; the first unsubscribes after one event. Then a callback unsubscribes itself while the bus is publishing. What does the log show?

```python
class Bus:
    def __init__(self):
        self._subs = []

    def subscribe(self, fn):
        self._subs.append(fn)
        return lambda: self._subs.remove(fn)

    def publish(self, event):
        for fn in list(self._subs):             # iterate over a copy
            fn(event)


log = []
bus = Bus()
unsubscribe = bus.subscribe(lambda e: log.append("a:" + e))
bus.subscribe(lambda e: log.append("b:" + e))
bus.publish("one")
unsubscribe()
bus.publish("two")
print(log)


bus2 = Bus()
def once(e):
    log.append("once:" + e)
    stop()


stop = bus2.subscribe(once)
bus2.subscribe(lambda e: log.append("tail:" + e))
bus2.publish("x")
print(log[-2:])
```

<details>
<summary>Answer</summary>

```text
['a:one', 'b:one', 'b:two']
['once:x', 'tail:x']
```

After `unsubscribe()` only `b` hears the second event (`b:two`). In the second bus, `once` removes itself in the middle of `publish`; because the bus iterates a **copy** of the list, the next subscriber still runs and the log ends with `once:x`, `tail:x`. Iterating the live list would skip a subscriber, which is the classic bug.

</details>

---

## 1. Why This Matters: The Interview Trap

"How do you notify multiple downstream subsystems—such as an audit logger, an email notifier, an inventory service, and a real-time analytics dashboard—when an order is placed without tightly coupling the order service to every one of them?"

Junior engineers usually fall into one of two traps:
1. **The Polling Trap:** *"Each downstream service can run a timer loop every 500ms to poll the database and check if new orders exist."* (This creates immense database contention, CPU waste, and high notification latency.)
2. **The Direct Spaghetti Coupling:** *"The `OrderService` constructor takes `EmailService`, `AuditService`, `InventoryService`, `SlackNotifier`, and `DataWarehouseSync`, calling them one by one."* (Adding a sixth consumer requires modifying the constructor and methods of `OrderService`, completely breaking the Open/Closed Principle and Single Responsibility Principle.)

Senior candidates explain **the Push Model and decoupled observation**:
- The **Subject** (or Publisher) maintains a collection of registered subscribers conforming to a contract or delegate signature.
- When state transitions occur, the subject broadcasts the event to all registered observers.
- The subject has zero compile-time or runtime knowledge of *who* is listening or *what* they do in response.

However, interviewers will immediately probe for the senior trap: **the Lapsed Listener Problem**. If you don't unhook an observer from a long-lived publisher, the garbage collector cannot collect the subscriber, leading to massive memory leaks in production.

---

## 1A. The Visual Story: Problem -> Analogy -> Solution

### The Problem (Why Naive Code Explodes)

Imagine a popular electronics store expecting a restock of a limited-edition GPU. Without Observer, you get one of two broken extremes: either hundreds of customers drive to the store every 5 minutes to ask *"Is it in stock yet?"* (wasteful polling that floods the store's staff/database), or the store blasts an email to *every* customer in its database—even people who only bought USB cables—whenever any item arrives (spam and hardcoded coupling).

### Real-World Analogy

Think of a **magazine or newsletter subscription**. Instead of walking to the newsstand every morning to check whether a new issue has been printed, you subscribe once. Whenever the publisher releases a new issue, it pushes copies *only* to active subscribers—and you can cancel your subscription anytime so the publisher stops delivering to your mailbox.

### Visual Problem -> Solution Diagram

**Before: Wasteful Polling or Hardcoded Spam**

```mermaid
flowchart TD
    C1["Customer 1"] -->|"Polls every 5s"| Store1["Store"]
    C2["Customer 2"] -->|"Polls every 5s"| Store1
    Store1 -->|"Hardcoded spam"| C3["Uninterested Buyer"]
```

**After: Event-Driven Push Subscription**

```mermaid
flowchart LR
    Store2["Store (Subject)"] -->|"Pushes event"| Sub1["EmailSubscriber"]
    Store2 -->|"Pushes event"| Sub2["AuditSubscriber"]
    Store2 -.->|"Unsubscribed"| Sub3["Former Subscriber"]
```

### Applicability & Pattern Relations

- **Use when** a state change in one object must automatically notify an unknown or dynamic number of other objects without hardcoding their types.
- **Use when** objects need to observe a publisher only temporarily (subscribe during a screen/session lifecycle, then unsubscribe).
- **Use when** you want to replace expensive polling loops with low-latency in-process push notifications.
- **Relations with Other Patterns:**
  - **Mediator:** Eliminates direct dependencies by routing *many-to-many* peer calls through a central hub; **Observer** is a *one-to-many* broadcast where observers register dynamically with a subject.
  - **Chain of Responsibility:** Passes a request sequentially until *one* handler processes it; **Observer** broadcasts an event to *all* active subscribers simultaneously.
  - **Pub/Sub Broker:** The distributed, cross-process evolution of Observer (using Kafka, RabbitMQ, or Redis) with durable queues and async retries.

---

> [!TIP]
> **Hands-on Checkpoint (Observer EventBus):** Build a decoupled pub/sub `EventBus` with safe unsubscribe during publish: [Design Pattern: Observer Event Bus](/practice/code/python-pattern-observer-bus/).

## 2. Visual Mental Model / Taxonomic Comparison

In the Observer pattern, the **Subject** maintains a list of observer callbacks or interface references. Observers register at runtime via `Subscribe()` and can deregister at any time.

**Broadcast Notification Flow**

```mermaid
flowchart LR
    Subject["OrderSubject\n- _subscribers\n+ Subscribe(handler)\n+ PlaceOrder(id, cust, amt)\n- Notify(orderEvent)"]
    Subject -->|1. Broadcasts| Email["EmailNotifier\n+ OnOrderPlaced(event)"]
    Subject -->|1. Broadcasts| Audit["AuditLogger\n+ OnOrderPlaced(event)"]
    Subject -->|1. Broadcasts| Inventory["InventoryService\n+ OnOrderPlaced(event)"]
```

**Subscription Lifecycle & Memory Safety**

```mermaid
flowchart TD
    Observer["Subscriber"] -->|"Subscribe(handler)"| Subject["OrderSubject"]
    Subject -->|"Returns"| Token["SubscriptionToken / Disposable\n+ Dispose()"]
    Token -.->|"Unhooks reference from"| Subject
```

### Taxonomic Comparison: Observer vs. Mediator vs. Pub/Sub Broker

Candidates often conflate these three communication patterns:

| Dimension | Observer Pattern | Mediator Pattern | Publish/Subscribe (Message Broker) |
| :--- | :--- | :--- | :--- |
| **Communication Style** | One-to-many broadcast (Subject $\to$ Observers). | Many-to-many orchestration (Colleagues $\leftrightarrow$ Mediator). | Many-to-many asynchronous message streaming. |
| **Process Boundary** | Strictly **in-process**, in-memory memory addresses. | Strictly **in-process**, in-memory references. | **Distributed / cross-process** across networks (Kafka, RabbitMQ, Redis). |
| **Coupling** | Subject knows observer contract; observers know subject event structure. | Colleagues know only the Mediator; mediator knows all colleagues. | **Zero coupling:** Publishers and subscribers do not know each other; broker routes messages. |
| **Timing & Execution** | **Synchronous by default:** Subject blocks until all observers finish. | **Synchronous by default:** Mediator coordinates immediate calls. | **Asynchronous:** Guaranteed delivery, persistent queues, retry policies, backpressure. |
| **Failure Mode** | An exception in Observer 1 can abort notifications to Observer 2. | Single point of failure inside complex mediator monolith. | Network partitions, serialization overhead, out-of-order delivery. |

---

## 3. Code Implementation

The following implementation demonstrates an `OrderSubject` that notifies multiple observers when a purchase occurs. It features an idiomatic unsubscription token (`IDisposable` in C#, callable unhook in Python) and exception-isolated dispatching so a failing observer cannot crash the subject or starve sibling observers.

````carousel
```python
from dataclasses import dataclass
from typing import Callable, List


@dataclass(frozen=True)
class OrderEvent:
  order_id: str
  customer: str
  total_amount: float


# --- Concrete Observers ---
class EmailNotifier:

  def on_order_placed(self, event: OrderEvent) -> None:
    print(
        f"[EmailNotifier] Confirmation email sent to {event.customer} for"
        f" order #{event.order_id}"
    )


class AuditLogger:

  def on_order_placed(self, event: OrderEvent) -> None:
    print(
        f"[AuditLogger] Audit record created: Order #{event.order_id}, Total:"
        f" ${event.total_amount:.2f}"
    )


class InventoryService:

  def on_order_placed(self, event: OrderEvent) -> None:
    print(f"[InventoryService] Inventory reserved for order #{event.order_id}")


# --- Subject with Subscription Token / Unsubscribe Support ---
class OrderSubject:

  def __init__(self) -> None:
    # Maintains registered callback handlers
    self._subscribers: List[Callable[[OrderEvent], None]] = []

  def subscribe(
      self, callback: Callable[[OrderEvent], None]
  ) -> Callable[[], None]:
    """Subscribes an observer and returns an unsubscription disposable function."""
    self._subscribers.append(callback)

    def unsubscribe() -> None:
      if callback in self._subscribers:
        self._subscribers.remove(callback)

    return unsubscribe

  def place_order(self, order_id: str, customer: str, amount: float) -> None:
    print(
        f"\n--- Order #{order_id} placed (${amount:.2f}) - Notifying Observers"
        " ---"
    )
    event = OrderEvent(order_id, customer, amount)
    self._notify(event)

  def _notify(self, event: OrderEvent) -> None:
    # Iterate over a snapshot copy to allow safe mutation/unsubscription during iteration
    for subscriber in list(self._subscribers):
      try:
        subscriber(event)
      except Exception as ex:
        print(f"[Error] Subscriber failed: {ex}")


if __name__ == "__main__":
  subject = OrderSubject()

  email_service = EmailNotifier()
  audit_service = AuditLogger()
  inventory_service = InventoryService()

  # Subscribe observers and retain unsubscribe disposables
  unsub_email = subject.subscribe(email_service.on_order_placed)
  unsub_audit = subject.subscribe(audit_service.on_order_placed)
  unsub_inventory = subject.subscribe(inventory_service.on_order_placed)

  # First event: all 3 observers notified
  subject.place_order("1001", "Alice", 129.50)

  # Unsubscribe email notifications (e.g., customer opted out)
  print("\n[Action] Unsubscribing EmailNotifier...")
  unsub_email()

  # Second event: only Audit and Inventory notified
  subject.place_order("1002", "Bob", 450.00)
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;

public record OrderEvent(string OrderId, string Customer, decimal TotalAmount);

// --- Concrete Observers ---
public class EmailNotifier
{
    public void OnOrderPlaced(OrderEvent e)
    {
        Console.WriteLine($"[EmailNotifier] Confirmation email sent to {e.Customer} for order #{e.OrderId}");
    }
}

public class AuditLogger
{
    public void OnOrderPlaced(OrderEvent e)
    {
        Console.WriteLine($"[AuditLogger] Audit record created: Order #{e.OrderId}, Total: ${e.TotalAmount:F2}");
    }
}

public class InventoryService
{
    public void OnOrderPlaced(OrderEvent e)
    {
        Console.WriteLine($"[InventoryService] Inventory reserved for order #{e.OrderId}");
    }
}

// --- Subject with Event and IDisposable Subscription Token ---
public class OrderSubject
{
    // C# native multicast delegate event
    public event Action<OrderEvent>? OrderPlaced;

    // Subscription helper returning IDisposable to cleanly prevent lapsed-listener leaks
    public IDisposable Subscribe(Action<OrderEvent> handler)
    {
        OrderPlaced += handler;
        return new SubscriptionToken(() => OrderPlaced -= handler);
    }

    public void PlaceOrder(string orderId, string customer, decimal amount)
    {
        Console.WriteLine($"\n--- Order #{orderId} placed (${amount:F2}) - Notifying Observers ---");
        var orderEvent = new OrderEvent(orderId, customer, amount);
        Notify(orderEvent);
    }

    private void Notify(OrderEvent orderEvent)
    {
        if (OrderPlaced == null) return;

        // Safely invoke each delegate separately to isolate exceptions
        foreach (Action<OrderEvent> handler in OrderPlaced.GetInvocationList())
        {
            try
            {
                handler(orderEvent);
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[Error] Subscriber failed: {ex.Message}");
            }
        }
    }

    private sealed class SubscriptionToken : IDisposable
    {
        private Action? _unsubscribe;

        public SubscriptionToken(Action unsubscribe)
        {
            _unsubscribe = unsubscribe;
        }

        public void Dispose()
        {
            _unsubscribe?.Invoke();
            _unsubscribe = null;
        }
    }
}

public class Program
{
    public static void Main()
    {
        var subject = new OrderSubject();

        var emailService = new EmailNotifier();
        var auditService = new AuditLogger();
        var inventoryService = new InventoryService();

        // Subscribe observers and retain unsubscribe disposables
        IDisposable unsubEmail = subject.Subscribe(emailService.OnOrderPlaced);
        IDisposable unsubAudit = subject.Subscribe(auditService.OnOrderPlaced);
        IDisposable unsubInventory = subject.Subscribe(inventoryService.OnOrderPlaced);

        // First event: all 3 observers notified
        subject.PlaceOrder("1001", "Alice", 129.50m);

        // Unsubscribe email notifications (e.g., customer opted out)
        Console.WriteLine("\n[Action] Unsubscribing EmailNotifier...");
        unsubEmail.Dispose();

        // Second event: only Audit and Inventory notified
        subject.PlaceOrder("1002", "Bob", 450.00m);
    }
}
```
````

**Expected Output (Both Languages):**

```text
--- Order #1001 placed ($129.50) - Notifying Observers ---
[EmailNotifier] Confirmation email sent to Alice for order #1001
[AuditLogger] Audit record created: Order #1001, Total: $129.50
[InventoryService] Inventory reserved for order #1001

[Action] Unsubscribing EmailNotifier...

--- Order #1002 placed ($450.00) - Notifying Observers ---
[AuditLogger] Audit record created: Order #1002, Total: $450.00
[InventoryService] Inventory reserved for order #1002
```

---

## 3A. Where It Is Used, Why It Exists & Progressive Buildup

### Where It Is Used (Real-World Systems & LLD Interviews)

| Domain / Ecosystem | Concrete Real-World Usage | LLD Interview Problem Where You Use It |
| :--- | :--- | :--- |
| **.NET** | `event EventHandler<T>`, `INotifyPropertyChanged`, Rx.NET `IObservable<T>`, `FileSystemWatcher` | Stock Price Ticker, Real-Time Order Status Tracker |
| **Python** | `logging.Handler`, `django.dispatch.Signal`, `asyncio.Future.add_done_callback`, PyQt signals | Pub/Sub Notification Hub, Auction Bidding System |
| **Go** | Channel fan-out broadcasters, `os/signal.Notify`, Kubernetes informers (`ResourceEventHandler`) | Distributed Config Watcher, Live Sports Scoreboard |
| **TypeScript** | DOM `addEventListener`, Node `EventEmitter`, RxJS `Subject` / `BehaviorSubject`, Redux `store.subscribe` | Collaborative Dashboard, Chat Room Presence System |

### Why It Is Used — The Step-by-Step Buildup (Before -> Pain -> Pattern)

#### Stage 0: Naive Code (Hardcoded Direct Calls in the Producer)
An `AuctionItem` service directly calls the two downstream services it knows about when a new bid arrives:

```python
class AuctionItem:
    def __init__(self, email_svc, audit_svc) -> None:
        self._email = email_svc
        self._audit = audit_svc
        self.highest_bid = 0.0

    def place_bid(self, bidder: str, amount: float) -> None:
        if amount > self.highest_bid:
            self.highest_bid = amount
            self._email.notify_outbid(bidder, amount)
            self._audit.log_bid(bidder, amount)
```

#### What Breaks as Requirements Grow
- **Requirement 2 arrives ("Add WebSocket Live UI Ticker, Fraud Detector, and Mobile Push Notifications"):** `AuctionItem` must now accept 5 constructor dependencies and call all 5 inside `place_bid()`. Every new feature forces edits to the core auction domain class, and unit-testing `AuctionItem` requires mocking 5 unrelated services.
- **Requirement 3 arrives ("Bidders can subscribe/unsubscribe from SMS alerts per item at runtime, and a failing WebSocket push must not block fraud logging"):** Hardcoded dependencies cannot be dynamically attached/detached per user, and an uncaught exception in `WebSocketTicker` aborts `AuditLogger`.

#### Step-by-Step Refactoring into Observer
1. **Invert the dependency:** `AuctionItem` no longer imports `EmailService` or `AuditService`; it holds a list of generic subscriber callbacks (`Callable[[BidEvent], None]`).
2. **Expose `subscribe()` returning an `unsubscribe()` token** so short-lived listeners (like WebSocket connections) clean up on disconnect and avoid the lapsed-listener memory leak.
3. **Iterate over a snapshot copy with per-handler `try/except`** so one failing or self-unsubscribing observer never breaks sibling observers.

### Progressive Real-World Examples (More & More Typical Use Cases)

#### Example A: Simple Core — In-Memory Temperature Sensor Alerting
A sensor broadcasts readings to any number of independent thresholds or loggers without knowing their types:

```python
class TemperatureSensor:
    def __init__(self) -> None:
        self._listeners: list = []

    def subscribe(self, fn) -> None:
        self._listeners.append(fn)

    def set_reading(self, celsius: float) -> None:
        for fn in list(self._listeners):
            fn(celsius)

alerts = []
sensor = TemperatureSensor()
sensor.subscribe(lambda c: alerts.append(f"HIGH:{c}") if c > 80 else None)
sensor.set_reading(85.0)
assert alerts == ["HIGH:85.0"]
```

#### Example B: Production Backend — Typed In-Process Domain Event Bus
In modular monoliths, services publish domain events (`UserRegistered`, `InvoicePaid`) to an in-process `DomainEventBus` that isolates exceptions and supports clean unsubscription:

```python
from collections import defaultdict
from dataclasses import dataclass
from typing import Callable, Type

@dataclass(frozen=True)
class UserRegistered:
    user_id: str
    email: str

class DomainEventBus:
    def __init__(self) -> None:
        self._handlers: dict[Type, list[Callable]] = defaultdict(list)

    def subscribe(self, event_type: Type, handler: Callable) -> Callable[[], None]:
        self._handlers[event_type].append(handler)
        return lambda: self._handlers[event_type].remove(handler)

    def publish(self, event: object) -> list[Exception]:
        errors: list[Exception] = []
        for handler in list(self._handlers[type(event)]):
            try:
                handler(event)
            except Exception as exc:
                errors.append(exc)
        return errors
```

#### Example C: Classic LLD Interview Problem — Stock Ticker / "Notify Me" Back-in-Stock System
In a "Design Amazon Notify-Me / Stock Market Ticker" LLD interview, `StockTicker` notifies only subscribers watching a specific symbol when its price crosses a threshold or stock becomes available:

```python
from collections import defaultdict
from typing import Callable

class StockExchangeSubject:
    def __init__(self) -> None:
        self._watchers: dict[str, list] = defaultdict(list)

    def watch(self, symbol: str, callback) -> Callable[[], None]:
        self._watchers[symbol].append(callback)
        return lambda: self._watchers[symbol].remove(callback)

    def update_price(self, symbol: str, new_price: float) -> None:
        for cb in list(self._watchers[symbol]):
            cb(symbol, new_price)
```

---

## 4. Where You Already Use It

Modern frameworks rely on the Observer pattern as a core building block:

### In .NET / C#
- **`event` Keyword & Delegates:** C# provides native syntax for the pattern. `event EventHandler<TEventArgs>` uses a thread-safe `MulticastDelegate` under the hood.
- **`INotifyPropertyChanged`:** The standard interface for UI and data-binding frameworks (WPF, .NET MAUI, Blazor). Whenever a property changes, views update automatically.
- **`IObservable<T>` and `IObserver<T>` (Reactive Extensions / Rx.NET):** Push-based sequence stream processing where observers subscribe to streams of data, errors, and completion signals.
- **`System.IO.FileSystemWatcher`:** Fires events (`Created`, `Changed`, `Deleted`, `Renamed`) when files are modified on disk.
- **`Microsoft.Extensions.Hosting.IHostApplicationLifetime`:** Exposes cancellation tokens and events (`ApplicationStarted`, `ApplicationStopping`, `ApplicationStopped`) for background service lifecycles.

### In Python
- **`logging.Handler`:** A `Logger` acts as a subject; whenever `logger.info()` is called, all attached handlers (`StreamHandler`, `FileHandler`, `SysLogHandler`) observe and process the `LogRecord`.
- **UI Toolkits (`tkinter`, `PyQt`, `PySide`):** Widgets emit signals when clicked, and callback slots observe the events.
- **`django.dispatch.Signal`:** Django signals (e.g., `post_save`, `pre_delete`) notify independent apps when database models change.
- **Asyncio Event Loops & Futures:** Calling `future.add_done_callback(fn)` registers an observer function to execute when a coroutine or task completes.

---

## 5. Pitfalls and When Not to Use It

1. **The Lapsed Listener Problem (Memory Leak):**
   - *Problem:* When an observer subscribes to an event on a publisher (`publisher.Event += observer.Handler`), the publisher holds a **strong reference** to the observer via the delegate's `.Target` property. If the publisher is long-lived (e.g., a singleton cache or application service) and the observer is short-lived (e.g., a scoped web request handler or UI window), the observer **cannot be garbage collected**. Memory leaks occur and grow over time.
   - *Fix:* Always unregister listeners (`-=`), implement `IDisposable` with unsubscription tokens, or use weak reference event patterns (such as `WeakEventManager` or Python's `weakref.ref`).

2. **Synchronous Blocking and Latency Spikes:**
   - *Problem:* By default, delegate invocation is synchronous. If the publisher iterates through 10 observers and Observer 4 makes a slow blocking HTTP call or database query, the publisher thread is blocked for seconds.
   - *Fix:* Observers must offload expensive operations to asynchronous tasks (`Task.Run` or worker queues), or use message brokers for out-of-process Pub/Sub.

3. **Exception Starvation in Multicast Delegates:**
   - *Problem:* In C#, invoking `MyEvent?.Invoke()` directly causes the runtime to iterate through the invocation list. If Observer 1 throws an unhandled exception, execution immediately terminates; Observers 2, 3, and 4 will **never execute**.
   - *Fix:* Use `MyEvent.GetInvocationList()` and iterate through delegates with explicit `try/catch` blocks (as shown in Section 3).

4. **Cascading / Re-Entrant Notification Loops:**
   - *Problem:* Observer A receives an event and updates a property on the Subject, which triggers another notification to Observer A. This results in stack overflow or an infinite CPU spike.
   - *Fix:* Suppress notifications while dispatching, or ensure events are strictly fired on distinct state boundaries with dirty-checking.

---

## 6. Exercises & Practical Drills

### Drill 1: The Lapsed Listener Memory Leak
Consider the following C# code in an ASP.NET Core web API:
```csharp
public class OrderController : ControllerBase
{
    private readonly GlobalMarketTicker _ticker; // Injected as Singleton

    public OrderController(GlobalMarketTicker ticker)
    {
        _ticker = ticker;
        _ticker.PriceChanged += OnPriceChanged;
    }

    private void OnPriceChanged(decimal price) => Console.WriteLine($"Price: {price}");
}
```
What critical memory problem exists in this design, and how should it be resolved?

<details>
<summary>Answer</summary>

**Problem:** `OrderController` is created as a short-lived scoped/transient object for every incoming HTTP request. However, `GlobalMarketTicker` is a long-lived **Singleton**. When the controller attaches `_ticker.PriceChanged += OnPriceChanged;`, the singleton `_ticker`'s multicast delegate retains a strong reference to the `OrderController` instance via `OnPriceChanged.Target`. The controller is never garbage collected after the HTTP request finishes. After 100,000 requests, 100,000 dead controller instances remain pinned in memory, causing an `OutOfMemoryException`.

**Fix:** Scoped/transient services should not subscribe to singleton events directly. If necessary, use a `WeakReference` handler, or implement `IDisposable` on the controller (or action filter) to ensure `_ticker.PriceChanged -= OnPriceChanged;` is invoked in `Dispose()`.
</details>

### Drill 2: Robust Multicast Invocation
Given a Python subject:
```python
def notify(self, data):
  for cb in self.callbacks:
    cb(data)
```
What two bugs can occur if:
1. `cb(data)` raises an exception?
2. `cb(data)` invokes `self.unsubscribe(cb)` during its execution?

<details>
<summary>Answer</summary>

1. **Exception abortion:** If one callback raises an exception, the loop terminates immediately, starving all subsequent callbacks.
2. **Collection modification during iteration (`RuntimeError`):** In Python, mutating a list (`remove()`) while iterating directly over it will skip elements or raise `RuntimeError: list changed size during iteration`.

**Fix:**
```python
def notify(self, data):
  # 1. Iterate over a shallow copy list(self.callbacks)
  for cb in list(self.callbacks):
    try:
      cb(data)
    except Exception as ex:
      logging.exception("Observer failed")
```
</details>

---

## 7. Interview Questions & Model Answers

<details>
<summary><strong>1. What is the Observer pattern? [BASIC]</strong></summary>

The Observer pattern is a behavioral design pattern that defines a one-to-many dependency between objects. When one object (the subject or publisher) changes its state, all its registered dependents (observers or subscribers) are automatically notified and updated.

The key architectural benefit is **loose coupling**: the subject does not need to know the concrete classes of the observers, how many observers exist, or what actions they take upon notification. It only relies on a shared observer interface or delegate signature. This enables new observers to be attached or removed dynamically at runtime without modifying the subject, directly adhering to the Open/Closed Principle.

</details>

<details>
<summary><strong>2. How do C# events implement the Observer pattern? [BASIC]</strong></summary>

C# provides language-level support for the Observer pattern through **delegates and events**.

Under the hood:
1. A delegate type (such as `Action<T>` or `EventHandler<TEventArgs>`) acts as the observer contract.
2. The `event` keyword encapsulates a private `MulticastDelegate` field within the subject class, exposing public `add` (`+=`) and `remove` (`-=`) accessor methods while preventing external callers from clearing the list or firing the event directly.
3. When an event is raised (`MyEvent?.Invoke(this, args)`), the underlying `MulticastDelegate` iterates through its internal linked list of subscriber delegates, invoking each method pointer synchronously. C# also supports decoupling through `IObservable<T>` and `IObserver<T>` in System.Reactive (Rx.NET).

</details>

<details>
<summary><strong>3. How can an event handler cause a memory leak? [TRICKY]</strong></summary>

This is known as the **Lapsed Listener Problem**.

When an observer subscribes to an event on a subject via `subject.MyEvent += observer.OnEvent;`, the subject's internal multicast delegate holds an invocation list where each entry stores two references: a pointer to the method and a **strong reference to the target object instance** (`observer`).

If the subject has a longer lifecycle than the observer—such as a singleton service, static event, or long-running UI root holding a reference to a transient child window or scoped service—the observer remains reachable through the subject's delegate chain. As a result, the garbage collector cannot reclaim the observer, causing severe memory leaks. To fix this, subscribers must explicitly unsubscribe (`-=`), use `IDisposable` unsubscription tokens, or utilize weak reference event patterns.

</details>

<details>
<summary><strong>4. What is the difference between Observer and Pub/Sub? [BASIC]</strong></summary>

Although both patterns enable event-driven architectures, they operate at fundamentally different architectural boundaries:

1. **Process Boundary:** The **Observer pattern** is strictly **in-process and in-memory**. The subject directly stores memory references or pointers to the observer objects. **Pub/Sub (Publish-Subscribe)** typically involves an **external message broker** (such as Kafka, RabbitMQ, or AWS SNS/SQS) spanning multiple processes, containers, or network nodes.
2. **Degree of Coupling:** In Observer, the subject and observer share the same memory space; an unhandled exception or slow operation in an observer directly impacts the subject thread. In Pub/Sub, the publisher and subscriber have **complete zero-knowledge decoupling**; they only share a serialized message schema (JSON, Protobuf), and messages are delivered asynchronously with persistent buffers and retries.
3. **Component Topography:** Observer has two main participants (Subject and Observer). Pub/Sub introduces a third independent participant (the Message Broker or Event Bus) that manages routing, filtering, topic subscriptions, and backpressure.

</details>

<details>
<summary><strong>5. A handler throws inside `notify`. What should happen to the other subscribers? [SCENARIO]</strong></summary>

Decide explicitly: either isolate (catch/log per handler so others still run) or fail fast. Letting one bad subscriber silently stop the rest is the usual bug.

</details>

<details>
<summary><strong>6. Can a handler unsubscribe itself while the subject is iterating? [TRICKY]</strong></summary>

Mutating the list during iteration breaks it (skipped items or an exception). Iterate over a copy/snapshot, as in the example above, or defer removals.

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Observer: A Subject That Survives Its Own Observers](/practice/code/observer-safe-subject/):** notify over a snapshot so callbacks may unsubscribe or subscribe mid-notify, and one failing observer does not stop the rest.
- **[Observer: An Observable Cell With Derived Cells](/practice/code/observer-observable-cell/):** a value that notifies watchers only on a real change, with derived cells that follow it.
- **[Observer: An Event Hub With Priorities and One-Shot Handlers](/practice/code/observer-priority-hub/):** handlers run by priority then arrival, and a once-handler is consumed before anything runs.

More practice on the same ideas:

- **[Design Pattern: Observer Event Bus](/practice/code/python-pattern-observer-bus/):** subscribe, publish and unsubscribe safely.
- **[Price Feed (Observer)](/practice/code/price-feed-observer/):** push updates to subscribers.
- **[Stock Ticker Observers](/practice/code/lld-stock-ticker/):** many observers of one feed.
- **[Publish-Subscribe Broker](/practice/code/lld-pubsub-broker/):** topics on top of observers.

For more practice, take the full quiz set [Design patterns: Observer](/practice/quiz/lld-pattern-observer/) (16 questions).

---

## Try it

Run this: subscribers register, the subject only calls `notify`. Then redraw it in [LLD Studio](/tools/lld-studio/); the [track hub](../README.md) has the pattern-choice drills.

```python
class Subject:
    def __init__(self): self._subs = []
    def subscribe(self, fn): self._subs.append(fn)
    def unsubscribe(self, fn): self._subs.remove(fn)
    def emit(self, v):
        for fn in list(self._subs): fn(v)        # copy: safe if a handler unsubscribes

seen = []
s = Subject(); s.subscribe(seen.append); s.emit(1)
s.unsubscribe(seen.append); s.emit(2)
assert seen == [1]
```

---

## What you'd say in two minutes

> "Observer lets a subject notify many subscribers without knowing who they are. I keep a list of observers with subscribe and unsubscribe and notify by looping over a copy, so a handler can unsubscribe safely. I catch errors per subscriber so one failure does not stop the others, and I watch for leaks from subscribers that are never removed."

## One-page cheat sheet

```text
OBSERVER  Subject.subscribe(o) / notify() -> o.update(data)
Decouples: subject doesn't know concrete listeners
C#: event + delegate (+= / -=)   Py: callbacks, signals, observable lists
Leaks: long-lived subject holds short-lived subscriber -> ALWAYS unsubscribe
Push (data in notify) vs pull (observer asks subject)
Observer = in-process, direct | Pub/Sub = broker in the middle, async
Pitfalls: ordering, exceptions in a handler, re-entrancy, threading
```

---

> [!cheatsheet] Observer — Master Cheat Sheet
> ### 1. Core Mechanics
> - **Subject & Subscribers:** Subject maintains a subscriber collection (`subscribe`, `unsubscribe`, `notify`) and knows only an interface or callback signature.
> - **Push vs. Pull:** Push passes the event payload directly in `notify(event)`; Pull notifies observers so they query only the Subject fields they need.
> - **Observer vs. Pub/Sub:** Observer is direct and in-process; Pub/Sub routes events asynchronously through a topic broker so neither side holds a reference to the other.
>
> ### 2. Safe Notification Rules
> - **Snapshot Iteration:** Iterate over `list(self._subs)` (a copy) so handlers can subscribe/unsubscribe mid-notify without mutating the active loop.
> - **Error Isolation:** Wrap each observer invocation in `try/except` so one failing listener never starves the remaining subscribers.
> - **Lock Discipline:** Copy the subscriber list under a lock, release the lock, then invoke callbacks to prevent deadlocks.
>
> ### 3. Production & Memory Checklist
> - [ ] Return a disposable subscription token (or use `weakref`) so short-lived listeners don't leak (Lapsed Listener problem)
> - [ ] Consume one-shot (`once`) handlers *before* invoking them to prevent duplicate re-entrant firing
> - [ ] In observable/derived cells, notify only when `new_value != old_value`
> - [ ] Use C# `event` (not raw `public Action`) so external callers can only `+=` / `-=`

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Observer Quiz](/practice/quiz/lld-dp-16-observer/).

<details>
<summary><strong>1. Why must <code>notify()</code> iterate over a copy of the subscriber list?</strong></summary>

Because an observer can call `subscribe()` or `unsubscribe()` while `notify()` is running; iterating over the live list skips elements or raises a mutation error.
</details>

<details>
<summary><strong>2. What happens if one observer raises an unhandled exception during notification?</strong></summary>

Without per-observer `try/except` isolation, the loop aborts and all remaining observers never receive the event.
</details>

<details>
<summary><strong>3. What is the Lapsed Listener memory leak?</strong></summary>

A long-lived Subject holds strong references to short-lived observers that forgot to unsubscribe, preventing garbage collection. Fix it with explicit unsubscribe/dispose tokens or weak references.
</details>

<details>
<summary><strong>4. How does Observer differ from Publish-Subscribe (Pub/Sub)?</strong></summary>

Observer is direct and typically synchronous in-process (Subject holds subscriber references). Pub/Sub places a broker/event bus in the middle so publishers and subscribers never know about each other.
</details>

<details>
<summary><strong>5. Why should you release the subscriber-list lock before calling observers?</strong></summary>

Holding the lock during callbacks risks deadlocks if an observer acquires another lock or calls `unsubscribe()` on another thread.
</details>

<details>
<summary><strong>6. When should a one-shot (<code>once</code>) handler be removed?</strong></summary>

Before invoking it, so if the handler triggers a nested emit it cannot fire a second time.
</details>

---

## Summary

- **Broadcast without tight coupling:** Subjects notify subscribers through a shared interface or callback without knowing their concrete types.
- **Iterate safely & isolate errors:** Always notify over a snapshot copy of subscribers and isolate exceptions per listener.
- **Prevent lapsed-listener leaks:** Return disposable tokens or use `weakref` so short-lived subscribers are cleanly detached.
- **Know the boundaries:** Use direct Observer for in-process notifications and a Pub/Sub broker when you need cross-service decoupling or async durability.

---

## Check yourself

> [!check]
> - I can write subscribe, unsubscribe and notify
> - I can iterate over a copy while notifying
> - I can isolate a failing subscriber
> - I can tell Observer from pub/sub with a broker
> - I can avoid memory leaks from forgotten subscriptions

## Go deeper on the site

- [25.15 · Strategy](../15-strategy/README.md): the previous lecture
- [25.17 · Command](../17-command/README.md): the next lecture
- [Track 25 overview](../README.md)

## Further reading

- [Microsoft Learn: Standard .NET Event Patterns](https://learn.microsoft.com/en-us/dotnet/standard/events/)
- [Microsoft Learn: IObserver<T> and IObservable<T> Interfaces](https://learn.microsoft.com/en-us/dotnet/api/system.iobserver-1)
- [Microsoft Learn: Handle the Lapsed Listener Leak with WeakEventManager](https://learn.microsoft.com/en-us/dotnet/desktop/wpf/advanced/weak-event-patterns)
- [Python 3 Documentation: weakref Module](https://docs.python.org/3/library/weakref.html)
- [Refactoring.Guru: Observer Design Pattern](https://refactoring.guru/design-patterns/observer)


## Next

**[25.17 · Command](../17-command/README.md)**: turning a request into an object.
