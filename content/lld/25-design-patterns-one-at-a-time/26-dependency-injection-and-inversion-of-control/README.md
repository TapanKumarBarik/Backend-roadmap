> **Track:** [25 · Design Patterns, One at a Time](../README.md) · **Part 26 of 30**

# 25.26 · Dependency Injection and Inversion of Control

<!-- hero: lld -->
**Low-Level Design · Lecture 25.26 · 25 minutes** · Prerequisites: [25.25 · Interpreter](../25-interpreter/README.md).

> [!sixty]
> 1. **Dependency injection** = a class receives its collaborators instead of creating them.
> 2. **Inversion of control** = the caller or framework owns the wiring, not the class.
> 3. Wire everything in one **composition root** near startup.
> 4. Constructor injection shows dependencies in the signature and makes tests simple.
> 5. A container is a convenience, not a requirement.

> [!TIP]
> **Study pack** · [Design patterns · 26 · PDF](/notes/lld-study-pack/pattern-26-dependency-injection-and-inversion-of-control.pdf)

## Roadmap

Dependency Injection means a class receives its collaborators instead of creating them. DIP is the principle, DI is the technique and an IoC container is the tool that wires it. The payoff is testing and swapping.

After this lecture you will be able to:

- tell DIP, DI and IoC apart
- inject through the constructor
- wire things in one composition root
- know when a container is overkill
- avoid the service locator trap

> [!key] **Receive, do not create.** Wire everything in one place near startup.

<!-- play: lld-pattern-selector-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `OrderService` receiving a `Mailer` and mark where the real one and the fake are created.


## A puzzle: the service that did not need a network

A service receives a mailer. In test the root wires a fake; in prod it wires the SMTP client. What happens in each environment?

```python
class Smtp:
    def send(self, to, body):
        raise ConnectionError("no network")


class Fake:
    def __init__(self):
        self.sent = []

    def send(self, to, body):
        self.sent.append((to, body))


class Service:                          # constructor injection: dependencies are visible
    def __init__(self, mailer):
        self.mailer = mailer

    def welcome(self, user):
        self.mailer.send(user, "welcome")
        return "ok"


def build(env):                         # the composition root: the one place that wires
    return Service(Fake() if env == "test" else Smtp())


svc = build("test")
print(svc.welcome("ann"), svc.mailer.sent)
try:
    build("prod").welcome("ann")
except ConnectionError as e:
    print("prod:", e)
```

<details>
<summary>Answer</summary>

```text
ok [('ann', 'welcome')]
prod: no network
```

In test the service sends through the fake, which records `[('ann', 'welcome')]`, and nothing touches a network. In prod the real mailer raises `no network` in this sandbox, so the failure is the mailer's, not the service's. The service never decided which mailer to use; the **composition root** (`build`) did. That is inversion of control in about ten lines.

</details>

---

## 1. Why This Matters: The Interview Trap

"What is dependency injection, and why use it?" is one of the most frequently asked low-level design questions. Candidates fail not because they cannot write `@inject` or `builder.Services.AddScoped<T>()`, but because they conflate four distinct architectural concepts: **IoC**, **DIP**, **DI**, and **DI Containers**.

### The Interview Trap: Conflating Principle, Pattern, and Tool

When asked: *"What is the difference between Inversion of Control, the Dependency Inversion Principle, and Dependency Injection?"*

- **The Weak Junior Answer:**  
  *"Dependency injection is when you use a container like Spring or `IServiceCollection` to inject classes so you don't have to write `new`. IoC, DIP, and DI all mean the same thing: letting the framework manage your objects."*

- **Why the Interviewer Rejects It:**  
  This answer proves the candidate has only used framework magic without understanding object-oriented fundamentals. DI does not require a framework or container. Conflating a design principle (DIP) with an architectural technique (IoC) and a specific design pattern (DI) reveals a lack of architectural precision.

- **The Strong Senior Answer:**  
  *"These concepts form a hierarchy from philosophy to implementation:*
  1. ***Inversion of Control (IoC)*** is the broad architectural philosophy where the control of execution or flow is inverted—the 'Hollywood Principle' (*Don't call us, we'll call you*). Frameworks, GUI event loops, and template methods are all manifestations of IoC.
  2. ***Dependency Inversion Principle (DIP)*** is a SOLID architectural guideline stating that high-level modules should not depend on low-level modules; both should depend on abstractions.
  3. ***Dependency Injection (DI)*** is a specific design pattern that implements IoC to fulfill DIP. Dependencies are supplied to a client from the outside (typically via constructor injection) rather than constructed internally.
  4. ***DI Container*** is an optional software tool (such as `Microsoft.Extensions.DependencyInjection` or Python's `punq`/`injector`) that automates object graph construction, lifetime management, and dependency resolution."*

### Core Trade-Offs and Failure Modes

| Aspect | Direct Instantiation (`new`) | Service Locator Anti-Pattern | Dependency Injection |
| :--- | :--- | :--- | :--- |
| **Coupling** | Tightly coupled to concrete implementation | Coupled to the locator and container API | Coupled only to contract/interface |
| **Dependency Visibility** | Hidden inside constructor or methods | Hidden inside method bodies | Explicit in constructor signature |
| **Unit Testability** | Hard (requires monkey-patching or impossible) | Fragile (requires configuring global locator) | Trivial (pass mocks or stubs directly) |
| **Failure Detection** | Compile-time / Import-time | Runtime exceptions (missing key in registry) | Compile-time / Startup composition root validation |
| **Reusability** | Zero across different environments | Low | High across CLI, Web, and Unit Tests |

---

## 1A. The Visual Story: Problem -> Analogy -> Solution

### The Problem (Why Naive Code Explodes)

Imagine an `OrderService` that processes customer checkouts. Inside its constructor, it directly instantiates `new SqlOrderRepository()`, `new StripePaymentGateway("sk_live_...")`, and `new SmtpEmailSender()`. Those classes in turn instantiate `new SqlConnection(...)` and `new HttpClient()`.

Now try to write a fast unit test for `OrderService.PlaceOrder()`. You cannot! Every test run tries to open a live SQL Server connection, charge a real Stripe card, and send an SMTP email. Swapping Stripe for Adyen or running an in-memory fake in CI requires editing `OrderService` itself—the exact high-level business policy that should never care *how* bytes hit a wire.

### Real-World Analogy

Think of **standardized electrical wall outlets and household appliances**. A toaster does not weld its own private copper power line directly to a coal power plant. Instead, the toaster exposes a standard **plug** (the interface/abstraction), and the building's **electrical grid** (the Composition Root / DI Container) supplies power from solar, hydro, or nuclear sources without the toaster ever knowing or caring. You can test the toaster on a portable battery or run it in a house without rebuilding the toaster.

### Visual Problem -> Solution Diagram

**Before: Hardcoded `new` Chains**

```mermaid
flowchart TD
    OS1["OrderService"] -->|"new SqlOrderRepo()"| SQL1["SqlOrderRepo"]
    OS1 -->|"new StripeGateway()"| ST1["StripeGateway"]
    ST1 -->|"new HttpClient()"| NET["Live Stripe API\n(Impossible to Unit Test)"]
```

**After: Dependency Injection**

```mermaid
flowchart TD
    Root["Composition Root\n(Main / DI Container)"] -->|"wires"| OS2["OrderService"]
    Root -->|"injects"| RepoImpl["SqlOrderRepo\nor FakeRepo"]
    Root -->|"injects"| PayImpl["StripeGateway\nor MockPay"]
    OS2 -.->|"depends on"| IRepo["IOrderRepository"]
    OS2 -.->|"depends on"| IPay["IPaymentGateway"]
    RepoImpl -.->|"implements"| IRepo
    PayImpl -.->|"implements"| IPay
```

### Applicability & Pattern Relations

**Use when:**
- You want to **decouple high-level business logic** from volatile infrastructure details (databases, HTTP clients, clocks, queues).
- You need **fast, deterministic unit tests** using fakes, stubs, or mocks without monkey-patching globals.
- Collaborators have **different lifetimes** (Singleton config, Scoped DB session per HTTP request, Transient validators) managed at a single Composition Root.

**Relations with Other Patterns:**
- **Factory / Abstract Factory:** DI containers act like supercharged Factories; you can also inject a Factory when a service needs to create short-lived objects on demand.
- **Strategy:** DI is the delivery mechanism that injects the chosen Strategy implementation into a Context class at runtime.
- **Template Method vs. DI:** Template Method uses inheritance (compile-time IoC), whereas DI uses composition (runtime IoC) and is far more flexible.

---

## 2. Visual Mental Model / Taxonomic Comparison

Understanding how IoC, DIP, DI, and DI Containers relate prevents confusing concepts during architectural evaluations:

**Part 1: Architectural Foundation (IoC & DIP)**

```mermaid
flowchart TD
    IoC["1. Inversion of Control (Philosophy)\nFramework calls app code (Web, Events, Template Method, DI)"]
    DIP["2. Dependency Inversion Principle (SOLID)\nHigh- & low-level modules depend on stable abstractions"]
    IoC --> DIP
```

**Part 2: Pattern & Tooling (DI & DI Container)**

```mermaid
flowchart TD
    DI["3. Dependency Injection (Pattern)\nPass collaborators via constructor; no 'new' in business logic"]
    Container["4. DI Container (Tooling)\nAutomates graph assembly & lifetimes (Transient, Scoped, Singleton)"]
    DI --> Container
```

### Constructor Injection vs. Service Locator vs. Direct Instantiation

**Anti-Pattern: Direct Instantiation & Service Locator**

```mermaid
flowchart TD
    A1["OrderService (Direct)"] -->|"calls new"| B1["StripeGateway (Concrete)"]
    A2["OrderService (Locator)"] -->|"queries at runtime"| LOC["Locator / Container"]
    LOC -->|"resolves"| B2["IPaymentGateway"]
```

**Best Practice: Constructor Injection**

```mermaid
flowchart TD
    COMP["Composition Root (Main / Startup)"] -->|"injects"| B3["StripeGateway"]
    COMP -->|"passes into constructor"| A3["OrderService"]
    A3 -.->|"depends only on"| B3Contract["IPaymentGateway (Contract)"]
```

### Comparison Matrix: DI Mechanics

| Injection Type | How It Works | When to Use | Trade-Off |
| :--- | :--- | :--- | :--- |
| **Constructor Injection** | Collaborators passed as parameters in class constructor | Default for **all mandatory dependencies** | Ensures object is never in an uninitialized state; constructor signature grows if class has too many responsibilities |
| **Method / Parameter Injection** | Collaborator passed directly to a single method invocation | Dependency needed for **only one action**, varies per call, or transient context | Keeps constructor clean; callers must pass the dependency on every method call |
| **Property / Setter Injection** | Collaborator assigned via public property/setter after instantiation | Optional dependencies with sensible default fallbacks | Temporal coupling: object may be invoked before property is populated |
| **Pure DI (Poor Man's DI)** | Constructing the entire dependency graph manually in `Main` | Small to mid-sized applications, microservices, high-performance paths | No framework overhead, 100% compile-time verified, but requires manual boilerplate for large graphs |

---

## 3. Code Implementation

The following example demonstrates:
1. **Contract Definitions (DIP):** `IPaymentGateway` and `INotificationService`.
2. **Concrete Implementations:** `StripePaymentGateway` and `EmailNotificationService`.
3. **Consumer Class:** `OrderProcessor` using constructor injection with zero reference to concrete classes or containers.
4. **Pure DI:** Manual composition root without any framework dependencies.
5. **Container Resolution:** Automated dependency graph resolution with lifecycle control.
6. **Isolated Unit Testing:** Effortless mocking with a test double (`FakePaymentGateway`).

````carousel
```python
from abc import ABC, abstractmethod
from typing import Any, Callable, Dict, Type


# ==========================================
# 1. Abstractions (DIP)
# ==========================================
class IPaymentGateway(ABC):

  @abstractmethod
  def charge(self, amount: float) -> str:
    pass


class INotificationService(ABC):

  @abstractmethod
  def send(self, recipient: str, message: str) -> str:
    pass


# ==========================================
# 2. Concretions
# ==========================================
class StripePaymentGateway(IPaymentGateway):

  def charge(self, amount: float) -> str:
    return f"Charged ${amount:.2f} via Stripe"


class EmailNotificationService(INotificationService):

  def send(self, recipient: str, message: str) -> str:
    return f"Sent email to {recipient}: {message}"


# Test Double (Mock) for isolated unit testing
class FakePaymentGateway(IPaymentGateway):

  def charge(self, amount: float) -> str:
    return f"[TEST MOCK] Simulated ${amount:.2f} charge"


# ==========================================
# 3. High-Level Consumer (Constructor Injection)
# ==========================================
class OrderProcessor:
  """High-level module depending strictly on abstractions.

  Notice: Zero reference to Stripe, Email, or any container.
  """

  def __init__(
      self, payment_gateway: IPaymentGateway, notifier: INotificationService
  ) -> None:
    self._payment_gateway = payment_gateway
    self._notifier = notifier

  def process_order(self, customer: str, amount: float) -> None:
    charge_msg = self._payment_gateway.charge(amount)
    notify_msg = self._notifier.send(customer, f"Receipt for ${amount:.2f}")
    print(f"{charge_msg} | {notify_msg}")


# ==========================================
# 4. Lightweight DI Container (Automated Assembly)
# ==========================================
class Container:
  """A clean, minimal DI container demonstrating service lifetimes."""

  def __init__(self) -> None:
    self._factories: Dict[Type, Callable[[], Any]] = {}
    self._singletons: Dict[Type, Any] = {}

  def register_transient(
      self, service_type: Type, factory: Callable[[], Any]
  ) -> None:
    self._factories[service_type] = factory

  def register_singleton(self, service_type: Type, instance: Any) -> None:
    self._singletons[service_type] = instance

  def resolve(self, service_type: Type) -> Any:
    if service_type in self._singletons:
      return self._singletons[service_type]
    if service_type in self._factories:
      return self._factories[service_type]()
    raise KeyError(f"Service '{service_type.__name__}' is not registered.")


# ==========================================
# 5. Composition Root / Execution
# ==========================================
if __name__ == "__main__":
  print("--- 1. Pure DI (Manual Composition) ---")
  # Pure DI: Assembling the graph by hand without any container library
  prod_gateway: IPaymentGateway = StripePaymentGateway()
  prod_notifier: INotificationService = EmailNotificationService()
  processor = OrderProcessor(prod_gateway, prod_notifier)
  processor.process_order("customer@example.com", 129.99)

  print("\n--- 2. Automated DI via Container ---")
  container = Container()
  container.register_singleton(IPaymentGateway, StripePaymentGateway())
  container.register_transient(
      INotificationService, lambda: EmailNotificationService()
  )
  container.register_transient(
      OrderProcessor,
      lambda: OrderProcessor(
          container.resolve(IPaymentGateway),
          container.resolve(INotificationService),
      ),
  )

  container_processor = container.resolve(OrderProcessor)
  container_processor.process_order("vip@example.com", 450.00)

  print("\n--- 3. Testing with Test Double (Mock) ---")
  # Unit testing requires no mocking libraries or container configurations
  test_processor = OrderProcessor(
      FakePaymentGateway(), EmailNotificationService()
  )
  test_processor.process_order("qa@example.com", 10.00)
```
<!-- slide -->
```csharp
using System;
using Microsoft.Extensions.DependencyInjection;

// ==========================================
// 1. Abstractions (DIP)
// ==========================================
public interface IPaymentGateway
{
    string Charge(decimal amount);
}

public interface INotificationService
{
    string Send(string recipient, string message);
}

// ==========================================
// 2. Concretions
// ==========================================
public class StripePaymentGateway : IPaymentGateway
{
    public string Charge(decimal amount) => $"Charged ${amount:F2} via Stripe";
}

public class EmailNotificationService : INotificationService
{
    public string Send(string recipient, string message) => $"Sent email to {recipient}: {message}";
}

// Test Double (Mock) for isolated unit testing
public class FakePaymentGateway : IPaymentGateway
{
    public string Charge(decimal amount) => $"[TEST MOCK] Simulated ${amount:F2} charge";
}

// ==========================================
// 3. High-Level Consumer (Constructor Injection)
// ==========================================
public class OrderProcessor
{
    private readonly IPaymentGateway _paymentGateway;
    private readonly INotificationService _notifier;

    // Mandatory dependencies explicitly declared in constructor
    public OrderProcessor(IPaymentGateway paymentGateway, INotificationService notifier)
    {
        _paymentGateway = paymentGateway ?? throw new ArgumentNullException(nameof(paymentGateway));
        _notifier = notifier ?? throw new ArgumentNullException(nameof(notifier));
    }

    public void ProcessOrder(string customer, decimal amount)
    {
        string chargeMsg = _paymentGateway.Charge(amount);
        string notifyMsg = _notifier.Send(customer, $"Receipt for ${amount:F2}");
        Console.WriteLine($"{chargeMsg} | {notifyMsg}");
    }
}

// ==========================================
// 4. Composition Root / Execution
// ==========================================
public class Program
{
    public static void Main()
    {
        Console.WriteLine("--- 1. Pure DI (Manual Composition) ---");
        // Pure DI: Direct constructor wiring without container overhead
        IPaymentGateway prodGateway = new StripePaymentGateway();
        INotificationService prodNotifier = new EmailNotificationService();
        var processor = new OrderProcessor(prodGateway, prodNotifier);
        processor.ProcessOrder("customer@example.com", 129.99m);

        Console.WriteLine("\n--- 2. Automated DI via Container ---");
        // Using standard Microsoft.Extensions.DependencyInjection container
        var services = new ServiceCollection();
        services.AddSingleton<IPaymentGateway, StripePaymentGateway>();
        services.AddTransient<INotificationService, EmailNotificationService>();
        services.AddTransient<OrderProcessor>();

        using (var provider = services.BuildServiceProvider())
        {
            var containerProcessor = provider.GetRequiredService<OrderProcessor>();
            containerProcessor.ProcessOrder("vip@example.com", 450.00m);
        }

        Console.WriteLine("\n--- 3. Testing with Test Double (Mock) ---");
        // Unit testing requires no container, reflection, or static state
        var testProcessor = new OrderProcessor(new FakePaymentGateway(), new EmailNotificationService());
        testProcessor.ProcessOrder("qa@example.com", 10.00m);
    }
}
```
````

**Expected Output (Both Languages):**

```text
--- 1. Pure DI (Manual Composition) ---
Charged $129.99 via Stripe | Sent email to customer@example.com: Receipt for $129.99

--- 2. Automated DI via Container ---
Charged $450.00 via Stripe | Sent email to vip@example.com: Receipt for $450.00

--- 3. Testing with Test Double (Mock) ---
[TEST MOCK] Simulated $10.00 charge | Sent email to qa@example.com: Receipt for $10.00
```

---

## 3A. Where It Is Used, Why It Exists & Progressive Buildup

### Where It Is Used (Real-World Systems & LLD Interviews)

| Domain / Ecosystem | Concrete Real-World Usage | LLD Interview Problem Where You Use It |
| :--- | :--- | :--- |
| **.NET** | `Microsoft.Extensions.DependencyInjection` (`IServiceCollection`), ASP.NET Core controller/minimal API activation, `IHttpClientFactory`, `IOptions<T>` | Payment Gateway Switcher, Multi-Channel Notification System |
| **Python** | FastAPI `Depends(...)` request-scoped injection, `pytest` fixture graph resolution, `punq` / `dependency-injector` | Multi-Tenant Auth & Rate-Limiting Middleware, Pluggable Cache Layer |
| **Go** | Explicit constructor wiring (`NewService(repo, clock)`), Google `wire` (compile-time codegen), Uber `fx` | Distributed Job Scheduler, HTTP Middleware Pipeline |
| **TypeScript** | NestJS `@Injectable()` container, Angular hierarchical injectors, `tsyringe` / InversifyJS | E-Commerce Checkout Orchestrator, Pluggable Analytics & Telemetry |

### Why It Is Used — The Step-by-Step Buildup (Before -> Pain -> Pattern)

Imagine you are building an account-security service that sends login alerts and writes an audit trail.

#### Stage 0: Naive Code (Direct Instantiation Inside Business Class)

```python
import os


class SmtpClient:
    def __init__(self, host: str):
        self.host = host  # Opens real network socket in production

    def send(self, to: str, body: str) -> None:
        raise ConnectionError(f"Cannot reach {self.host} from CI")


class PostgresAuditStore:
    def __init__(self, dsn: str):
        self.dsn = dsn

    def write(self, event: str) -> None:
        raise ConnectionError(f"No Postgres at {self.dsn}")


class SecurityAlertService:
    def __init__(self):
        # PAIN: Concrete collaborators are hard-wired inside the constructor
        self._smtp = SmtpClient("smtp.prod.internal")
        self._audit = PostgresAuditStore(os.environ.get("DB_DSN", "postgres://prod"))

    def alert_suspicious_login(self, email: str) -> None:
        self._smtp.send(email, "New login detected")
        self._audit.write(f"ALERT:{email}")
```

#### What Breaks as New Requirements Arrive

1. **Requirement 2 (Fast, Hermetic Unit Tests in CI):** Every attempt to instantiate `SecurityAlertService()` in `pytest` crashes with `ConnectionError` because it immediately constructs production `SmtpClient` and `PostgresAuditStore`. Engineers are forced into fragile `unittest.mock.patch` hacks tied to private attribute names.
2. **Requirement 3 (Channel & Environment Switching):** Enterprise tenants want alerts delivered via Slack or PagerDuty instead of SMTP, and local development needs a console logger. Adding `if channel == "slack": ...` inside `SecurityAlertService` bloats the business class with vendor SDKs and breaks the Open/Closed Principle.

#### Step-by-Step Refactoring Into Dependency Injection

1. **Step 1 — Invert Dependencies (DIP):** Define narrow `Protocol` interfaces (`AlertSender`, `AuditStore`) owned by the domain/application layer.
2. **Step 2 — Constructor Injection (DI):** Accept `AlertSender` and `AuditStore` as `__init__` parameters; delete all `SmtpClient(...)` / `PostgresAuditStore(...)` calls from `SecurityAlertService`.
3. **Step 3 — Wire in the Composition Root:** Construct concrete classes once at application startup (`build_prod_service()`), and pass lightweight in-memory fakes in tests.

```python
from typing import List, Protocol


class AlertSender(Protocol):
    def send(self, to: str, body: str) -> None: ...


class AuditStore(Protocol):
    def write(self, event: str) -> None: ...


class SecurityAlertService:
    def __init__(self, sender: AlertSender, audit: AuditStore):
        self._sender = sender
        self._audit = audit

    def alert_suspicious_login(self, email: str) -> None:
        self._sender.send(email, "New login detected")
        self._audit.write(f"ALERT:{email}")


# In-memory test doubles (zero mocking frameworks needed)
class FakeSender:
    def __init__(self):
        self.sent: List[tuple] = []

    def send(self, to: str, body: str) -> None:
        self.sent.append((to, body))


class InMemoryAudit:
    def __init__(self):
        self.events: List[str] = []

    def write(self, event: str) -> None:
        self.events.append(event)


fake_sender, fake_audit = FakeSender(), InMemoryAudit()
svc = SecurityAlertService(sender=fake_sender, audit=fake_audit)
svc.alert_suspicious_login("alice@example.com")
assert fake_sender.sent == [("alice@example.com", "New login detected")]
assert fake_audit.events == ["ALERT:alice@example.com"]
```

### Progressive Real-World Examples (More & More Typical Use Cases)

#### Example A (Simple Core): Deterministic Clock Injection for Token Expiry

Calling `datetime.utcnow()` directly inside business logic makes TTL and expiration tests flaky. Injecting a `Clock` abstraction makes time-sensitive logic 100% deterministic.

```python
from datetime import datetime, timedelta, timezone
from typing import Protocol


class Clock(Protocol):
    def now(self) -> datetime: ...


class SystemClock:
    def now(self) -> datetime:
        return datetime.now(timezone.utc)


class FixedClock:
    def __init__(self, current: datetime):
        self.current = current

    def advance(self, seconds: int) -> None:
        self.current += timedelta(seconds=seconds)

    def now(self) -> datetime:
        return self.current


class SessionTokenValidator:
    def __init__(self, clock: Clock, ttl_seconds: int = 300):
        self._clock = clock
        self._ttl = timedelta(seconds=ttl_seconds)

    def is_expired(self, issued_at: datetime) -> bool:
        return (self._clock.now() - issued_at) > self._ttl


t0 = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
clock = FixedClock(t0)
validator = SessionTokenValidator(clock=clock, ttl_seconds=60)
assert validator.is_expired(t0) is False
clock.advance(61)
assert validator.is_expired(t0) is True
```

#### Example B (Production Backend / Middleware): Request-Scoped Composition Root

Web frameworks like ASP.NET Core and FastAPI manage **Singleton** (app-wide config/pool) vs. **Scoped** (per-HTTP-request DB session) lifetimes. Even without a framework, a clean composition root enforces lifetime boundaries.

```python
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class AppConfig:
    rate_limit_per_min: int = 100


class RateLimiter(Protocol):
    def allow(self, client_id: str) -> bool: ...


class InMemoryRateLimiter:
    def __init__(self, config: AppConfig):
        self._limit = config.rate_limit_per_min
        self._counts: dict[str, int] = {}

    def allow(self, client_id: str) -> bool:
        count = self._counts.get(client_id, 0) + 1
        self._counts[client_id] = count
        return count <= self._limit


class RequestContext:
    def __init__(self, request_id: str):
        self.request_id = request_id


class ApiEndpoint:
    def __init__(self, limiter: RateLimiter, ctx: RequestContext):
        self._limiter = limiter
        self._ctx = ctx

    def handle(self, client_id: str) -> int:
        if not self._limiter.allow(client_id):
            return 429
        return 200


# Composition Root: Singleton config + Singleton limiter + Scoped request context
singleton_config = AppConfig(rate_limit_per_min=2)
singleton_limiter = InMemoryRateLimiter(singleton_config)

assert ApiEndpoint(singleton_limiter, RequestContext("req-1")).handle("u1") == 200
assert ApiEndpoint(singleton_limiter, RequestContext("req-2")).handle("u1") == 200
assert ApiEndpoint(singleton_limiter, RequestContext("req-3")).handle("u1") == 429
```

#### Example C (Classic LLD Interview Problem): Ride-Sharing Fare & Surge Service

In a "Design Uber/Lyft" LLD interview, `RideFareService` must remain decoupled from surge-pricing providers and trip persistence so new pricing rules or regional tax calculators can be swapped cleanly.

```python
from typing import Protocol


class SurgeProvider(Protocol):
    def multiplier_for(self, zone: str) -> float: ...


class FareCalculator(Protocol):
    def base_fare(self, distance_km: float, duration_min: float) -> float: ...


class StandardFareCalculator:
    def base_fare(self, distance_km: float, duration_min: float) -> float:
        return 2.50 + (1.20 * distance_km) + (0.25 * duration_min)


class StaticSurgeProvider:
    def __init__(self, zones: dict[str, float]):
        self._zones = zones

    def multiplier_for(self, zone: str) -> float:
        return self._zones.get(zone, 1.0)


class RideFareService:
    def __init__(self, calculator: FareCalculator, surge: SurgeProvider):
        self._calculator = calculator
        self._surge = surge

    def quote(self, zone: str, distance_km: float, duration_min: float) -> float:
        raw = self._calculator.base_fare(distance_km, duration_min)
        return round(raw * self._surge.multiplier_for(zone), 2)


fare_svc = RideFareService(
    calculator=StandardFareCalculator(),
    surge=StaticSurgeProvider({"airport": 1.5}),
)
assert fare_svc.quote("airport", distance_km=10, duration_min=20) == 29.25
assert fare_svc.quote("suburbs", distance_km=10, duration_min=20) == 19.50
```

---

## 4. Where You Already Use It

Dependency injection is the bedrock of modern backend software design:

- **In .NET / ASP.NET Core:**
  - `Microsoft.Extensions.DependencyInjection`: The default IoC container built into .NET (`IServiceCollection` and `IServiceProvider`).
  - **Service Lifetimes:**
    - `AddTransient<T>()`: Created every time requested. Used for lightweight, stateless services.
    - `AddScoped<T>()`: Created once per client request (HTTP request scope). Standard for database contexts (`DbContext`).
    - `AddSingleton<T>()`: Created once on first resolution and cached for application lifetime. Used for in-memory caches and configuration objects.
  - **Controller and Minimal API Activation:** ASP.NET Core inspects controller constructors or endpoint delegates and automatically injects registered services from the current request scope.
  - `IHttpClientFactory`: Resolves managed `HttpClient` instances while handling transient HTTP message handler lifetimes and DNS caching.

- **In Python:**
  - `pytest` Fixtures: When a test function declares arguments (`def test_order(db_session, mock_gateway):`), `pytest` inspects parameter names, resolves their fixture dependencies recursively, and injects them. This is pure Inversion of Control and Dependency Injection in action.
  - **FastAPI `Depends()`:** Declaring parameters like `def get_user(db: Session = Depends(get_db))` injects request-scoped database sessions or authentication tokens into path operation functions.
  - **Libraries:** Packages like `punq`, `dependency-injector`, and `injector` provide formal IoC containers with type hint auto-wiring and lifecycle scoping in enterprise Python architectures.

---

## 5. Pitfalls and When Not to Use It

### 1. The Service Locator Anti-Pattern
Instead of injecting dependencies through the constructor, a class takes a reference to the container or locator and calls `locator.GetService<IPayment>()` directly inside its methods:
```csharp
// ANTI-PATTERN: Service Locator
public class BadOrderProcessor
{
    private readonly IServiceProvider _provider;
    public BadOrderProcessor(IServiceProvider provider) => _provider = provider;

    public void ProcessOrder(decimal amount)
    {
        // Dependencies are hidden! Calling code cannot see what this class needs to run.
        var gateway = _provider.GetRequiredService<IPaymentGateway>();
        gateway.Charge(amount);
    }
}
```
- **Why it is toxic:** It hides class dependencies. Looking at the constructor signature tells you nothing about what the class requires to function. It couples your business logic to a container interface, breaks runtime safety, and causes unexpected runtime exceptions during testing if a service was not registered.

### 2. Captive Dependencies (Scope Mismatch)
Occurs when a service with a longer lifetime holds onto a service with a shorter lifetime.
- **Example:** A `Singleton` service (application lifetime) receives a `Scoped` service (such as an EF Core `DbContext` tied to an HTTP request) via constructor injection.
- **The Consequence:** The `DbContext` is captured permanently by the Singleton, staying alive for the lifetime of the application. It never disposes, its change tracker grows infinitely causing memory leaks, and concurrent requests sharing the Singleton cause multi-threaded database access crashes.
- **ASP.NET Core Protection:** `BuildServiceProvider(validateScopes: true)` catches captive dependencies during application startup in development mode.

### 3. Constructor Over-Injection (SRP Violation)
When a class constructor requires 8, 10, or more parameters (`public OrderService(IUserRepo, IOrderRepo, IEmailer, IPayment, IInventory, IAuditLogger, IMetricCollector, ISmsSender)`), the problem is not DI. The problem is a blatant violation of the **Single Responsibility Principle**.
- **Fix:** Group cohesive behavior into facade services, domain services, or split the class using Command/Query Segregation (CQRS) or Mediators.

### 4. Over-Engineering with Containers for Trivial Scripts
In small scripts, command-line utilities, or simple Lambdas/Azure Functions, configuring a complete DI container with reflection and configuration scanning adds unnecessary cognitive overhead and startup latency. Prefer **Pure DI** (manual object instantiation in `Main`) whenever the dependency graph is small and static.

---

## 6. Exercises & Practical Drills

### Drill 1: Spot and Fix the Captive Dependency
Examine this ASP.NET Core startup registration:
```csharp
builder.Services.AddScoped<IUserRepository, SqlUserRepository>();
builder.Services.AddSingleton<UserActivityCache>();

public class UserActivityCache
{
    private readonly IUserRepository _userRepo;
    public UserActivityCache(IUserRepository userRepo)
    {
        _userRepo = userRepo;
    }
}
```
What will happen at runtime? How do you remediate it without changing `UserActivityCache` to Scoped?

<details>
<summary>Answer</summary>

**The Problem (Captive Scope):**  
`UserActivityCache` is a Singleton, but it injects `IUserRepository`, which is Scoped. The Singleton holds a single instance of `SqlUserRepository` forever, keeping any underlying database connection or `DbContext` alive for the process lifetime. This causes stale queries, memory growth, and concurrency exceptions when multiple HTTP threads access the cache simultaneously. In ASP.NET Core with `validateScopes: true`, the application will throw an `InvalidOperationException` on startup.

**Remediation:**  
Do not inject the scoped dependency directly into the Singleton's constructor. Instead, inject an `IServiceScopeFactory`, and create a short-lived scope only when an operation runs:

```csharp
public class UserActivityCache
{
    private readonly IServiceScopeFactory _scopeFactory;

    public UserActivityCache(IServiceScopeFactory scopeFactory)
    {
        _scopeFactory = scopeFactory;
    }

    public async Task RefreshUserAsync(int userId)
    {
        using var scope = _scopeFactory.CreateScope();
        var repo = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var user = await repo.GetByIdAsync(userId);
        // update cache...
    }
}
```
</details>

### Drill 2: Refactoring Service Locator to Pure Constructor Injection
You encounter this Python legacy class:
```python
class NotificationManager:

  def notify_user(self, user_id: str, message: str) -> None:
    # Anti-pattern: Service Locator lookup
    config = ServiceLocator.get("ConfigService")
    email_client = ServiceLocator.get("EmailClient")
    audit_log = ServiceLocator.get("AuditLog")

    if config.is_email_enabled():
      email_client.send(user_id, message)
      audit_log.record(f"Sent email to {user_id}")
```
Refactor this class to use proper Dependency Injection. Explain what improves.

<details>
<summary>Answer</summary>

**Refactored Implementation:**
```python
from typing import Protocol


class IConfigService(Protocol):

  def is_email_enabled(self) -> bool:
    ...


class IEmailClient(Protocol):

  def send(self, recipient: str, body: str) -> None:
    ...


class IAuditLog(Protocol):

  def record(self, message: str) -> None:
    ...


class NotificationManager:

  def __init__(
      self,
      config: IConfigService,
      email_client: IEmailClient,
      audit_log: IAuditLog,
  ) -> None:
    self._config = config
    self._email_client = email_client
    self._audit_log = audit_log

  def notify_user(self, user_id: str, message: str) -> None:
    if self._config.is_email_enabled():
      self._email_client.send(user_id, message)
      self._audit_log.record(f"Sent email to {user_id}")
```

**Improvements:**
1. **Explicit Contract:** Any developer (and static type checkers like `mypy`) can immediately see that `NotificationManager` requires three specific dependencies to function.
2. **Decoupled from Global State:** The class no longer depends on the static `ServiceLocator`.
3. **Effortless Unit Testing:** In tests, instantiate `NotificationManager(MockConfig(), MockEmailClient(), MockAuditLog())` directly without configuring global service locator registries.
</details>

---

## 7. Interview Questions & Model Answers

<details>
<summary><strong>1. What is dependency injection, and why use it? [BASIC]</strong></summary>

Dependency Injection (DI) is a structural design pattern in which an object receives its collaborators from an external provider rather than instantiating them itself. Instead of writing `_repo = new SqlRepository()` inside a service, the service declares `public OrderService(IRepository repo)` in its constructor.

We use DI for three primary reasons:
1. **Decoupling and Testability:** By depending on abstractions, we can substitute test doubles (mocks, stubs, or in-memory fakes) in unit tests without touching production code or hitting databases and network endpoints.
2. **Single Responsibility and Separation of Concerns:** A business class focuses purely on its business logic; it is relieved of the responsibility of knowing how to configure, instantiate, or tear down complex collaborator graphs.
3. **Centralized Lifecycle and Configuration Management:** Object creation and lifetimes (Transient, Scoped, Singleton) are managed centrally in a Composition Root, making configuration changes uniform across the entire application.

</details>

<details>
<summary><strong>2. What is the difference between IoC, DI and DIP? [BASIC]</strong></summary>

These three terms represent different conceptual levels of software architecture:

- **Inversion of Control (IoC)** is a broad architectural design philosophy. In traditional programming, application code controls the flow and calls libraries. Under IoC, the framework controls the execution flow and calls custom application code (the Hollywood Principle: *'Don't call us, we'll call you'*). Examples include GUI event loops, web middleware pipelines, and template methods.
- **Dependency Inversion Principle (DIP)** is one of the five SOLID design principles. It states that high-level business policy modules should not depend on low-level implementation details; both must depend on stable abstractions (interfaces or abstract base classes).
- **Dependency Injection (DI)** is a specific design pattern used to achieve Inversion of Control in compliance with the Dependency Inversion Principle. It supplies instantiated concrete dependencies to a class through its constructor, method, or property from the outside.

In summary: DIP is the **principle** (what to aim for), IoC is the **philosophy** (how control is inverted), and DI is the **concrete pattern** (how dependencies are passed).

</details>

<details>
<summary><strong>3. What is a DI container? [BASIC]</strong></summary>

A DI Container (or IoC container) is an infrastructure library that automates dependency injection and lifetime management across an application's object graph.

When an application bootstraps in its Composition Root, services and their interfaces are registered with the container alongside their intended lifetimes:
- **Transient:** A fresh instance is created on every resolution.
- **Scoped:** A single instance is shared within a logical boundary, such as an HTTP request.
- **Singleton:** Exactly one instance is created and shared across the entire application process.

When the application resolves a root component (like an ASP.NET Core controller), the container uses reflection or source-generated factories to inspect constructor parameters, recursively resolves every prerequisite collaborator down the dependency tree, and instantiates the complete object graph automatically. Containers also track disposable objects (`IDisposable` / `IAsyncDisposable`) and trigger cleanup when their scope ends.

</details>

<details>
<summary><strong>4. Why is the service locator called an anti-pattern? [TRICKY]</strong></summary>

The Service Locator is considered an anti-pattern because it achieves dependency lookup at the cost of breaking encapsulation, testability, and runtime safety:

1. **It Hides Class Dependencies:** When a class accepts an `IServiceProvider` or queries a global `ServiceLocator.Get<T>()`, its public constructor signature lies. A constructor with zero parameters or only a container parameter appears ready to use, but will crash at runtime with a `NullReferenceException` if an internal dependency was omitted from the registry.
2. **It Couples Code to the Locator Infrastructure:** Classes become tightly coupled to a specific service locator library rather than relying solely on pure domain contracts.
3. **It Impairs Unit Testing:** To test a class using a service locator, developers must set up, mock, and tear down the global locator's internal dictionary rather than simply passing mock instances directly into a constructor.
4. **It Converts Compile-Time Checks into Runtime Crashes:** With Constructor Injection, missing a dependency causes a compile-time error. With a Service Locator, failures only surface when execution reaches that specific line of code at runtime.

</details>

<details>
<summary><strong>5. A constructor takes 9 dependencies. What does that tell you? [SCENARIO]</strong></summary>

The class likely has too many responsibilities (SRP). Split it, or group cohesive dependencies into a facade. Hiding them behind a service locator only masks the problem.

</details>

<details>
<summary><strong>6. What is a captive dependency? [TRICKY]</strong></summary>

A longer-lived service (singleton) that captures a shorter-lived one (scoped, e.g. `DbContext`), keeping it alive far too long and sharing it across requests. Fix by resolving a scope per operation or changing lifetimes.

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[DI Container: Singletons, Transients and Cycles](/practice/code/di-container-lifetimes-cycles/):** write a container that builds parts from factories, caches singletons and names a dependency cycle.
- **[DI: Build a Class From the Types in Its Constructor](/practice/code/di-autowire-by-annotation/):** read the annotated constructor and build every dependency, reporting missing providers and cycles.
- **[DI: A Rate Limiter You Can Test Without Waiting](/practice/code/di-rate-limiter-injected-clock/):** inject the clock so the tests move time by hand.

More practice on the same ideas:

- **[Order Processor with Injected Parts](/practice/code/order-processor-di/):** inject collaborators into a processor.
- **[Billing Service: Injected Gateway, Retries, Idempotency Key](/practice/code/constructor-injection-billing/):** a service with injected parts.
- **[SOLID DIP: Injected Notifier Port](/practice/code/python-solid-dip-notification-port/):** depend on a port.
- **[Make the Order Service Testable](/practice/code/lld-testable-order-service/):** make a hard-wired service injectable.

For more practice, take the full quiz set [Design patterns: dependency injection and inversion of control](/practice/quiz/lld-pattern-dependency-injection/) (16 questions).

---

## Try it

Run this: the same service works with real or fake dependencies because they are passed in. Then redraw it in [LLD Studio](/tools/lld-studio/); the [track hub](../README.md) has the pattern-choice drills.

```python
class Clock:
    def now(self): return "real-time"
class FixedClock:
    def now(self): return "2026-01-01"

class Invoice:
    def __init__(self, clock): self.clock = clock         # constructor injection
    def stamp(self): return f"issued {self.clock.now()}"

assert Invoice(FixedClock()).stamp() == "issued 2026-01-01"
```

---

## What you'd say in two minutes

> "Dependency Injection means a class receives its collaborators instead of creating them. DIP is the principle that I depend on abstractions, DI is the technique of passing them in, and an IoC container is a tool that does the wiring. I prefer constructor injection and a single composition root, and I avoid a service locator, which hides dependencies again."

## One-page cheat sheet

```text
DIP principle: depend on abstractions | DI technique: pass them in | IoC container: auto-wires
Constructor injection = default (required deps) | method injection = per-call | property = optional
Lifetimes: Transient (new each) | Scoped (per request) | Singleton (one)
Captive dependency: singleton holding scoped/transient -> bug
Composition root: ONE place that builds the object graph (Program.cs / main)
Service Locator = anti-pattern (hidden deps, runtime errors)
Smell: `new` of a service inside business code; ctor with 8+ params
```

---

## Quiz

<details>
<summary><strong>1. How do DIP, DI, and IoC relate to one another?</strong></summary>

**Answer:** **DIP** (Dependency Inversion Principle) is the design rule to depend on abstractions; **DI** (Dependency Injection) is the technique of passing collaborators in; **IoC** (Inversion of Control) is the broader shift where the caller or framework—not the class—owns the wiring.

</details>

<details>
<summary><strong>2. Why is constructor injection preferred over property/setter injection?</strong></summary>

**Answer:** Constructor injection declares required collaborators explicitly in the class signature and guarantees the object is fully initialized when constructed.

</details>

<details>
<summary><strong>3. What is a "Composition Root"?</strong></summary>

**Answer:** The single place near application startup (`Program.cs` or `main()`) where concrete implementations are wired together, keeping business classes free of `new` on external services.

</details>

<details>
<summary><strong>4. What is a "Captive Dependency" bug in ASP.NET Core DI?</strong></summary>

**Answer:** When a **Singleton** service holds a **Scoped** (or Transient) dependency—such as an EF Core `DbContext`—keeping it alive across concurrent requests instead of per-request.

</details>

<details>
<summary><strong>5. Why is the Service Locator pattern (`container.resolve(...)` inside business code) an anti-pattern?</strong></summary>

**Answer:** It hides dependencies from the constructor signature, couples domain classes to the container, and turns missing registrations into runtime failures.

</details>

<details>
<summary><strong>6. Do you need an IoC container to practice Dependency Injection?</strong></summary>

**Answer:** No. Passing collaborators manually into constructors in `main()` ("Pure DI") is complete Dependency Injection; a container is only a convenience for large object graphs.

</details>

For more practice, take the full 16-question quiz set: [Design Patterns: Dependency Injection and Inversion of Control](/practice/quiz/lld-dp-26-di-and-ioc/).

> [!cheatsheet] Dependency Injection and Inversion of Control — Master Cheat Sheet
> ### 1. Core Concepts
> - **DIP -> DI -> IoC:** Depend on abstractions (`Protocol` / `interface`), inject via constructor, and wire in one **Composition Root**.
> - **Injection styles:** Constructor (required), Method (per-call), Property (optional).
>
> ### 2. Lifetimes & Traps
> - **Lifetimes:** `Transient` (new each time), `Scoped` (one per request), `Singleton` (one per app).
> - **Captive dependency:** Never inject Scoped into Singleton (use `IServiceScopeFactory`).
> - **Service Locator:** Avoid resolving from a container inside business logic.
>
> ### 3. Design & Interview Checklist
> - [ ] Inject volatile collaborators (DB, HTTP, clock, mailer) via constructor
> - [ ] Wire concrete implementations in one Composition Root near startup
> - [ ] Check lifetimes so a longer-lived service never captures a shorter-lived one
> - [ ] Split classes whose constructors grow past ~5–7 dependencies

## Check yourself

> [!check]
> - I can tell DIP, DI and IoC apart
> - I can inject through the constructor
> - I can wire things in one composition root
> - I can know when a container is overkill
> - I can avoid the service locator trap

## Go deeper on the site

- [25.25 · Interpreter](../25-interpreter/README.md): the previous lecture
- [25.27 · Repository and Unit of Work](../27-repository-and-unit-of-work/README.md): the next lecture
- [Track 25 overview](../README.md)

## Further reading

- [Microsoft Learn: Dependency injection in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/dependency-injection)
- [Martin Fowler: Inversion of Control Containers and the Dependency Injection pattern](https://martinfowler.com/articles/injection.html)
- [Mark Seemann: Dependency Injection Principles, Practices, and Patterns](https://www.manning.com/books/dependency-injection-principles-practices-patterns)
- [PEP 544: Protocols: Structural subtyping (static duck typing)](https://peps.python.org/pep-0544/)
- [Microsoft Learn: Service Locator is an Anti-Pattern](https://blog.ploeh.dk/2010/02/03/ServiceLocatorIsAnAntiPattern/)


## Summary

- **Receive, don't `new`:** Dependency Injection passes collaborators into a class (preferring constructor injection) so business logic stays decoupled and testable with fakes.
- **One Composition Root:** Wire concrete implementations in a single startup location (`Program.cs` / `main()`), using Pure DI for small apps or an IoC container for large graphs.
- **Guard lifetimes:** Match `Transient`, `Scoped`, and `Singleton` lifetimes carefully to prevent Captive Dependency bugs (e.g., never inject a Scoped `DbContext` into a Singleton).
- **Avoid Service Locator:** Keep dependencies explicit in constructor signatures rather than pulling them from a global container.

## Next

**[25.27 · Repository and Unit of Work](../27-repository-and-unit-of-work/README.md)**: collection-like access to stored data.
