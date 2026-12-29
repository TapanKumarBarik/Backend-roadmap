> **Track:** [34 · SOLID in Depth](../README.md) · **Part 5 of 6**

# 34.5 · Dependency Inversion Principle (DIP)

<!-- hero: lld -->
**Low-Level Design · Lecture 34.5 · 35 minutes** · Prerequisites: [04 · Interface Segregation Principle](../04-interface-segregation-principle/README.md).

> [!sixty]
> 1. **DIP**: high-level code should not depend on low-level details; both depend on an abstraction.
> 2. A class that builds `SmtpMailer()` inside itself cannot be tested without a network.
> 3. Depend on a small port (`send`) and receive the implementation in the constructor.
> 4. Tests pass a spy; production passes the real mailer.
> 5. Wire things together in one place near startup.

## Roadmap

A class that calls `Database()` or `datetime.now()` inside its business rule cannot be tested without a database or a real clock. DIP says high-level policy and low-level detail should both depend on an abstraction that the **policy** owns. This lecture separates inversion, injection and inversion of control.

After this lecture you will be able to:

- separate inversion, injection and inversion of control
- define an interface owned by the high-level code
- inject the clock, randomness and network as dependencies
- wire real parts only at the edge of the program
- test business code with a fake instead of a real service

> [!key] **Business code names an interface it owns; something at the edge plugs the real one in.** Time, randomness and the network count as dependencies too.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Read the puzzle at the top and predict its output before you open the answer.

> [!TIP]
> **PDF Study Pack (Python Edition):** Download [Dependency Inversion Principle (Python PDF)](/notes/lld-study-pack/solid-05-dependency-inversion-principle.pdf) or get the [Complete Study Guide](/notes/lld-study-pack/solid-complete-guide.pdf).


## A puzzle: a welcome email that needed the network

One class creates its own mailer; another receives a port. The first is run, and the second is run with a spy. What do you see?

```python
class SmtpMailer:
    def send(self, to, text):
        raise ConnectionError("no network")


class Welcome:                                    # depends on a concrete class
    def __init__(self):
        self.mailer = SmtpMailer()

    def run(self, to):
        return self.mailer.send(to, "welcome")


class Port:
    def send(self, to, text):
        raise NotImplementedError


class WelcomeDI:                                  # depends on an abstraction, injected
    def __init__(self, port):
        self.port = port

    def run(self, to):
        return self.port.send(to, "welcome")


class Spy(Port):
    def __init__(self):
        self.sent = []

    def send(self, to, text):
        self.sent.append(to)
        return "ok"


try:
    Welcome().run("ann")
except ConnectionError as e:
    print("hard-wired:", e)
spy = Spy()
print(WelcomeDI(spy).run("ann"), spy.sent)
```

<details>
<summary>Answer</summary>

```text
hard-wired: no network
ok ['ann']
```

The hard-wired class fails in a test with `hard-wired: no network`, because it created `SmtpMailer` itself. The injected one works with a spy: it returns `ok` and the spy recorded `['ann']`. Nothing in `WelcomeDI` changed; only the object it was given did.

</details>

---

---

## 1. Lesson map

| Step | What you do | Section |
| :--- | :--- | :--- |
| 1 | See a service welded to its database | 2 |
| 2 | Separate inversion, injection and IoC | 3 |
| 3 | Invert it, in Python, C#, Go, and TypeScript | 4 |
| 4 | Test it with a fake, and wire it at the root | 5 |
| 5 | Drills | 6 |
| 6 | Interview answers | 7 |

---

## 1A. The Visual Story: Problem -> Analogy -> Solution

### The Problem (Why Naive Code Explodes)

In naive code, `OrderService` instantiates `SqlOrderStore()` (or `new MySqlRepo()`) directly inside its constructor. The high-level business rule (`total > 0`) is welded to a concrete database driver: you cannot unit-test `place()` without spinning up SQL, dependencies are hidden from callers, and switching storage engines forces edits inside core domain logic.

### Real-World Analogy

Imagine **soldering a desk lamp's wires directly into your house's electrical junction box** instead of using a **wall plug**. You cannot test the lamp on a portable battery, move it to another outlet, or swap the power grid without an electrician. When both the lamp and the house wiring depend on a standard socket contract, either side can be swapped independently.

### Visual Problem -> Solution Diagram

**Before: Policy Depends on Detail**

```mermaid
flowchart TD
  OS1["OrderService (Business Policy)"] -->|instantiates directly| DB1["SqlOrderStore (Low-Level Detail)"]
```

**After: Inverted Dependency**

```mermaid
flowchart LR
  OS2["OrderService (Policy)"] --> IF["OrderStore (Interface)"]
  DB2["SqlOrderStore"] -.implements.-> IF
  FK["FakeOrderStore"] -.implements.-> IF
```

### Where It Is Used (Production & LLD Interviews)

| Ecosystem / Context | Concrete Application of DIP |
| :--- | :--- |
| **.NET (ASP.NET Core)** | `IServiceCollection` DI container wiring `IOrderStore` -> `SqlOrderStore` in `Program.cs` (Composition Root) |
| **Python (FastAPI)** | `Depends(...)` injection, `Protocol` / `ABC` ports in domain packages with SQLAlchemy/HTTP adapters at the edge |
| **Go** | Consumer-defined interfaces (small interfaces in the caller's package) wired in `cmd/server/main.go` |
| **TypeScript (NestJS / Inversify)** | Constructor injection with `@Inject(TOKEN)` symbols bound to concrete repositories in module configuration |
| **LLD Interviews** | **Order / Checkout Service** (`OrderStore`, `PaymentGateway`), **Rate Limiter** (`Clock`, `CounterStore`), **Uber / Ride-Sharing** (`DriverMatcher`, `LocationStore`) |

---

> [!TIP]
> **Hands-on Checkpoint (DIP Port Injection):** Decouple `AlertService` from concrete senders using an injected `FakeNotifier`: [SOLID DIP: Injected Notifier Port](/practice/code/python-solid-dip-notification-port/).

## 2. The smell: policy that knows its tools

```python
class SqlOrderStore:
    def __init__(self):
        self.rows = []

    def save(self, order_id, total):
        self.rows.append((order_id, total))
        return "saved to SQL"


class OrderService:
    def __init__(self):
        self.store = SqlOrderStore()        # the policy builds its own detail

    def place(self, order_id, total):
        if total <= 0:
            raise ValueError("total must be positive")
        return self.store.save(order_id, total)


print(OrderService().place("o1", 25.0))
```

Output:

```text
saved to SQL
```

`OrderService` holds the business rule (a total must be positive) but it also **chooses** the storage. Consequences:

- A test of the rule must run the real store. With a real database that is slow and fragile.
- Moving to another storage means editing the business class.
- Dependencies are hidden inside the constructor, so nobody can see what the class needs.

The arrows of the source code point **from policy to detail**. DIP flips them.

---

## 3. Inversion, injection and inversion of control

These three are often mixed up:

| Term | What it is |
| :--- | :--- |
| **Dependency Inversion** (the principle) | Depend on abstractions. The high-level module **owns** the interface, and the low-level module implements it. |
| **Dependency Injection** (a technique) | Pass the implementation in from outside: constructor, method argument or a container. |
| **Inversion of Control** (a broader idea) | A framework calls your code instead of your code calling the framework (a container, a web framework, event handlers). |

Injection is the usual way to **achieve** inversion, but you can inject a concrete class and still have no inversion at all.

**Before:**

```mermaid
flowchart LR
  S1["OrderService"] --> D1["SqlOrderStore"]
```

**After:**

```mermaid
flowchart LR
  S2["OrderService"] --> I["OrderStore (owned by service)"]
  D2["SqlOrderStore"] -.implements.-> I
```

After inversion, the SQL class depends on the interface that the business layer defines. The arrow from detail to policy is the "inversion".

---

## 4. The fix in Python, C#, Go, and TypeScript

````carousel
```python
from abc import ABC, abstractmethod


class OrderStore(ABC):                    # owned by the business layer
    @abstractmethod
    def save(self, order_id, total): ...


class OrderService:
    def __init__(self, store: OrderStore):    # the dependency is visible and replaceable
        self._store = store

    def place(self, order_id, total):
        if total <= 0:
            raise ValueError("total must be positive")
        return self._store.save(order_id, total)


class SqlOrderStore(OrderStore):          # detail, at the edge
    def __init__(self):
        self.rows = []

    def save(self, order_id, total):
        self.rows.append((order_id, total))
        return "saved to SQL"


class FakeOrderStore(OrderStore):         # for tests
    def __init__(self):
        self.saved = []

    def save(self, order_id, total):
        self.saved.append((order_id, total))
        return "fake"


# Production wiring (the composition root):
print(OrderService(SqlOrderStore()).place("o1", 25.0))

# A test: no database, the rule is checked alone.
fake = FakeOrderStore()
service = OrderService(fake)
service.place("o2", 10.0)
print(fake.saved)
try:
    service.place("o3", -1)
except ValueError as e:
    print("rejected:", e)
print(len(fake.saved))
```
<!-- slide -->
```csharp
public interface IOrderStore                       // owned by the business layer
{
    string Save(string orderId, decimal total);
}

public class OrderService
{
    private readonly IOrderStore _store;
    public OrderService(IOrderStore store) => _store = store;

    public string Place(string orderId, decimal total)
    {
        if (total <= 0) throw new ArgumentException("total must be positive");
        return _store.Save(orderId, total);
    }
}

public class SqlOrderStore : IOrderStore
{
    public string Save(string orderId, decimal total) => "saved to SQL";
}
```
<!-- slide -->
```go
package main

import "errors"

// OrderStore is owned by the business layer.
type OrderStore interface {
	Save(orderID string, total float64) string
}

type OrderService struct {
	store OrderStore
}

func NewOrderService(store OrderStore) *OrderService {
	return &OrderService{store: store}
}

func (s *OrderService) Place(orderID string, total float64) (string, error) {
	if total <= 0 {
		return "", errors.New("total must be positive")
	}
	return s.store.Save(orderID, total), nil
}

// SqlOrderStore is a low-level detail wired in main().
type SqlOrderStore struct{}

func (SqlOrderStore) Save(orderID string, total float64) string {
	return "saved to SQL"
}
```
<!-- slide -->
```typescript
// Owned by the business layer.
export interface OrderStore {
  save(orderId: string, total: number): string;
}

export class OrderService {
  constructor(private readonly store: OrderStore) {}

  place(orderId: string, total: number): string {
    if (total <= 0) {
      throw new Error("total must be positive");
    }
    return this.store.save(orderId, total);
  }
}

// Low-level detail, wired at the composition root.
export class SqlOrderStore implements OrderStore {
  save(_orderId: string, _total: number): string {
    return "saved to SQL";
  }
}
```
````

Output:

```text
saved to SQL
[('o2', 10.0)]
rejected: total must be positive
1
```

The last line shows the rule's guard works and a rejected order was **not** saved, checked with no database.

In ASP.NET Core the container does the wiring:

```csharp
builder.Services.AddScoped<IOrderStore, SqlOrderStore>();
builder.Services.AddScoped<OrderService>();
```

The one place that lists the concrete classes is the **composition root**. Everything else stays free of them.

---

## 5. Time, randomness and the network are dependencies too

The same rule applies to anything that makes a test slow or non-repeatable:

```python
from datetime import datetime, timedelta


class Clock(ABC):
    @abstractmethod
    def now(self): ...


class FixedClock(Clock):
    def __init__(self, moment):
        self.moment = moment

    def now(self):
        return self.moment


class TrialPolicy:
    def __init__(self, clock: Clock):
        self._clock = clock

    def is_expired(self, started_at):
        return self._clock.now() - started_at > timedelta(days=14)


started = datetime(2026, 1, 1)
print(TrialPolicy(FixedClock(datetime(2026, 1, 10))).is_expired(started))
print(TrialPolicy(FixedClock(datetime(2026, 1, 20))).is_expired(started))
```

Output:

```text
False
True
```

Without the injected `Clock`, the test would call `datetime.now()` and either wait two weeks or become flaky around midnight.

**Do not overdo it.** Not every class needs an interface. Wrap things that **change or cannot be run in a test**: databases, clocks, networks, file systems, randomness. A pure helper like `slugify(text)` needs no interface.

---

## 6. Practice theory: three drills

### Drill 1: find the hidden dependency

```python
class Notifier:
    def alert(self, text):
        import smtplib
        server = smtplib.SMTP("smtp.example.com")
        server.sendmail("a@x", "b@y", text)
```

**Question:** What is wrong, and what is the smallest fix?

<details>
<summary>Answer</summary>

The class creates its own SMTP client, so a test would send real mail or fail to connect. Introduce a `MailSender` interface that `Notifier` receives in its constructor, with an `SmtpMailSender` as the production class and a fake that records messages for tests.

</details>

### Drill 2: who owns the interface?

Layers: `billing` (business rules) and `stripe_adapter` (calls Stripe).

**Question:** In which package does the `PaymentGateway` interface live?

<details>
<summary>Answer</summary>

In `billing`. The business layer defines the abstraction it needs (`charge(amount, token)`), and `stripe_adapter` imports it and implements it. If the interface lived in the adapter, billing would still import the adapter, and nothing would be inverted.

</details>

### Drill 3: is this over-engineering?

```python
def slugify(text):
    return text.lower().replace(" ", "-")
```

**Question:** Should `slugify` be injected through an interface?

<details>
<summary>Answer</summary>

No. It is a stable, pure function with no I/O and no variation. An interface would add noise and no benefit. DIP is for boundaries that change or need a fake.

</details>

---

## 7. Interview corner

**"What is the Dependency Inversion Principle?"**
High-level modules should not depend on low-level modules; both should depend on abstractions. The business code owns an interface, and the database or HTTP code implements it. The dependency arrow in the source points toward the policy.

**"What is the difference between DIP and dependency injection?"**
DIP is the design rule about the direction of dependencies. Injection is one way to supply the implementation, through a constructor or a container. I can inject a concrete class and still have no inversion.

**"Where do you create the real objects?"**
In the composition root, near the start of the program: a `main` function, the startup file or the container's configuration. Nowhere else knows the concrete classes.

**"How does DIP make code easier to test?"**
The unit test passes a fake that implements the same interface, so the rule runs in memory in milliseconds, with no database, network or real clock.

---

## What you'd say in two minutes

> "Dependency inversion says policy should not depend on detail; both depend on an abstraction, and the policy owns that abstraction. In practice I give the class a port and inject the real adapter at the composition root. The clock, random numbers and the network are dependencies too, so a test can pass a fake and run in milliseconds."

## 8. Cheat sheet

| Idea | Remember |
| :--- | :--- |
| The rule | Policy depends on abstractions it owns; details implement them |
| The technique | Constructor injection, wired in the composition root |
| What to wrap | Databases, clocks, network, files, randomness |
| What not to wrap | Pure helpers and stable internal code |
| The smell | `new ConcreteThing()` inside business code, `datetime.now()` in rules |

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[DIP: A Cache That Is Handed the Clock](/practice/code/dip-ttl-cache-clock/):** time as an injected dependency.
- **[DIP: Wire the Parts at the Edge, Not Inside the Class](/practice/code/dip-composition-root/):** one build function knows the concrete parts.
- **[DIP: An Adapter From a Vendor SDK to a Port You Own](/practice/code/dip-vendor-sms-adapter/):** the policy owns the interface, the adapter bends the vendor.

More practice on the same ideas:

- **[SOLID DIP: Injected Notifier Port](/practice/code/python-solid-dip-notification-port/):** depend on an injected port.
- **[Order Processor with Injected Parts](/practice/code/order-processor-di/):** inject collaborators.
- **[Billing Service: Injected Gateway, Retries, Idempotency Key](/practice/code/constructor-injection-billing/):** inject a gateway.
- **[Notification Dispatcher](/practice/code/notification-dispatcher/):** depend on an abstraction.

For more practice, take the full quiz set [SOLID in depth: dependency inversion](/practice/quiz/solid-in-depth-dip/) (16 questions).

---

---

## Check yourself

> [!check]
> - I can separate inversion, injection and inversion of control
> - I can define an interface owned by the high-level code
> - I can inject the clock, randomness and network as dependencies
> - I can wire real parts only at the edge of the program
> - I can test business code with a fake instead of a real service

> [!cheatsheet] Dependency Inversion Principle (DIP) — Master Cheat Sheet
> ### 1. DIP vs. DI vs. IoC
> - **Dependency Inversion (Principle):** High-level policy and low-level detail both depend on an abstraction **owned by the policy** (`OrderService` -> `OrderStore` <- `SqlOrderStore`).
> - **Dependency Injection (Technique):** Passing collaborators in from outside (constructor, method, or container); injecting a concrete class still has no inversion.
> - **Inversion of Control (IoC):** A framework or container invokes your code instead of your code calling it.
>
> ### 2. Boundaries & Composition Root
> - **Wrap Volatile/I/O Boundaries:** Databases, networks, file systems, `Clock` (`datetime.now()`), and randomness—so tests pass in-memory fakes/spies and run in milliseconds.
> - **Composition Root:** Wire concrete implementations in one place at startup (`main` / `Program.cs` / DI container), never inside domain services.
>
> ### 3. Design & Interview Checklist
> - [ ] Ensure the interface (`PaymentGateway`, `OrderStore`) lives in the **policy** package, not the adapter package
> - [ ] Eliminate `new ConcreteDetail()` and `datetime.now()` calls inside business logic
> - [ ] Skip interfaces for pure, stable helpers like `slugify(text)`

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Dependency Inversion Principle Quiz](/practice/quiz/lld-solid-05-dip/).

<details>
<summary><strong>1. What is the difference between Dependency Inversion (DIP) and Dependency Injection (DI)?</strong></summary>

<strong>DIP</strong> is the architectural rule that high-level policy should depend on abstractions it owns rather than concrete details. <strong>DI</strong> is the technique of passing dependencies in from outside (e.g., via constructor)—you can inject a concrete class and still violate DIP.
</details>

<details>
<summary><strong>2. In a layered app with <code>billing</code> (policy) and <code>stripe_adapter</code> (detail), which package should own the <code>PaymentGateway</code> interface?</strong></summary>

<code>billing</code>. If the interface lived in <code>stripe_adapter</code>, the business layer would still import and depend on the adapter package, so nothing would be inverted.
</details>

<details>
<summary><strong>3. Why should <code>datetime.now()</code> and random generators be treated as dependencies and injected via a <code>Clock</code> or port?</strong></summary>

Calling system time or randomness directly makes unit tests slow, non-deterministic, or flaky around boundaries like midnight. Injecting a <code>FixedClock</code> lets tests verify expiration rules deterministically in milliseconds.
</details>

<details>
<summary><strong>4. What is the "composition root" and where does it live?</strong></summary>

The composition root is the single place near application startup (such as <code>main()</code> or <code>Program.cs</code>) where concrete implementations are instantiated and wired into services.
</details>

<details>
<summary><strong>5. Why did <code>Welcome()</code> fail in the puzzle while <code>WelcomeDI(spy)</code> succeeded?</strong></summary>

<code>Welcome()</code> hard-wired <code>self.mailer = SmtpMailer()</code> inside its constructor, forcing a real network call. <code>WelcomeDI(port)</code> accepted an abstraction, allowing tests to pass an in-memory <code>Spy</code>.
</details>

<details>
<summary><strong>6. When is creating an interface for DIP over-engineering?</strong></summary>

When wrapping pure, stable internal helpers (like <code>slugify(text)</code>) that have no I/O, no external state, and no testing difficulty.
</details>

---

## Summary

- **Invert the source dependency:** high-level business policy defines and owns the port/interface; low-level adapters (`SqlOrderStore`, `SmtpMailer`) implement it.
- **Inject at the boundary:** pass databases, networks, clocks, and randomness through constructors so domain rules stay pure and testable with in-memory fakes.
- **Wire at the composition root:** keep concrete class instantiation confined to startup/DI configuration, never inside business services.
- **Be pragmatic:** wrap I/O and volatile boundaries, not pure deterministic helper functions.

## Go deeper on the site

- [34.4 · Interface Segregation Principle (ISP)](../04-interface-segregation-principle/README.md): the previous lecture
- [34.6 · SOLID Refactoring Drills](../06-solid-refactoring-drills/README.md): the next lecture
- [Quiz: DIP, dependency inversion](/practice/quiz/solid-in-depth-dip/)
- [Track 34 overview](../README.md)

## Further reading

- Robert C. Martin, *Clean Architecture* (2017), chapter 11, "DIP: The Dependency Inversion Principle".
- Martin Fowler, [Inversion of Control Containers and the Dependency Injection pattern](https://martinfowler.com/articles/injection.html), 2004.

## Next

**[34.6 · SOLID Refactoring Drills](../06-solid-refactoring-drills/README.md)**: refactoring one messy class through all five principles.
