> **Track:** [25 · Design Patterns, One at a Time](../README.md) · **Part 2 of 30**

# 25.2 · Singleton: Where to Use It, How, and When Not To

<!-- hero: lld -->
**Low-Level Design · Lecture 25.2 · 25 minutes** · Prerequisites: [25.1 · How to Answer Any Design Pattern Question](../01-how-to-answer-any-pattern-question/README.md).

> [!sixty]
> 1. **Singleton** = exactly one instance with a global access point.
> 2. In Python a module is already a singleton; `__new__` can also return the same object.
> 3. The risk: hidden global state, hard tests and thread races on first creation.
> 4. Prefer creating one object in the composition root and passing it in.
> 5. Say when you would use it: a config, a pool or a registry that truly must be unique.

> [!TIP]
> **Study pack** · [Design patterns · 02 · PDF](/notes/lld-study-pack/pattern-02-singleton.pdf)

## Roadmap

Singleton is the pattern interviewers like to attack: one instance and a global access point. The honest answer is that it is **usually a smell**, because it hides a dependency and shared state. This lecture shows the classic version, why it fails in tests and threads, and the modern replacement.

After this lecture you will be able to:

- write a thread-safe singleton
- explain why a global instance hurts testing
- replace it with a DI container singleton lifetime
- say when one instance is truly required
- name the hidden-dependency trade-off

> [!key] **Keep the idea of one instance, drop the global access.** Let a container or the composition root create it once and hand it in.

<!-- play: lld-pattern-selector-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `Config` as a classic singleton and then as an injected object, and mark what a test can replace.


## A puzzle: two configs, or one

A `Config` returns the same object every time, while `Config2` is an ordinary class. After setting `debug` on the first, what does the second see?

```python
class Config:
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance.values = {}
        return cls._instance


a, b = Config(), Config()
a.values["debug"] = True
print(a is b, b.values)


class Config2:
    def __init__(self):
        self.values = {}


c, d = Config2(), Config2()
c.values["debug"] = True
print(c is d, d.values)                  # two objects, two states
```

<details>
<summary>Answer</summary>

```text
True {'debug': True}
False {}
```

With `__new__` returning a cached instance, `a is b` is `True`, so `b.values` shows `{'debug': True}`: the state is **shared**. The ordinary class makes two objects, and `d.values` stays `{}`. That sharing is the point and the danger: any code anywhere can change the unique object, so tests leak into each other. Create it once at startup and inject it when you can.

</details>

---

## 1. Why This Matters: The Interview Trap

The Singleton pattern is simultaneously the most famous and most abused pattern in software engineering. 

In technical interviews, asking about Singleton is rarely about checking if you know how to write a private constructor. It is a **litmus test for concurrency knowledge, memory models, and architectural maturity**.

### The Junior Trap
- **Weak Answer:** *"Singleton is a class that guarantees only one instance exists in memory. You make the constructor private, declare a static field, and provide a `public static GetInstance()` method that creates it if it doesn't exist yet."*

An interviewer will immediately dismantle this answer with three follow-up traps:
1. *"What happens when two threads call `GetInstance()` at the exact same microsecond on a multicore CPU?"* (Race condition creates two instances).
2. *"How do you write isolated, parallel unit tests for a class that calls `DatabaseConnection.Instance.ExecuteQuery()`?"* (You cannot; global state bleeds across tests).
3. *"Why is Singleton considered an antipattern in modern microservice architectures?"* (It hides dependencies, creates tight coupling, and violates the Single Responsibility Principle).

### The Senior Reality
- **Strong Answer:** *"The Singleton pattern ensures a class has only one instance and provides a single global access point. While historically used for hardware access, logging, or connection pools, the classic GoF implementation is widely considered an antipattern because it introduces hidden global state, temporal coupling, and destroys unit test isolation.*
*In modern production systems, we achieve thread-safe, single-instance semantics via our Dependency Injection container (e.g., `AddSingleton` in ASP.NET Core or container scoping in Python). When writing an explicit Singleton, thread safety must be guaranteed using `Lazy<T>` in C# or thread-safe double-checked locks/metaclasses in Python."*

---

## 1A. The Visual Story: Problem -> Analogy -> Solution

### The Problem (Why Naive Code Explodes)
Imagine an e-commerce backend where `OrderService`, `InventoryService`, and `BillingService` each instantiate `new DatabasePool()` or `new AppConfig()` independently. Every incoming HTTP request parses configuration files from disk or opens 20 fresh TCP connections—exhausting database connection limits within seconds. Worse, if a developer tries to fix this with a mutable global variable (`GLOBAL_CONFIG = ...`), any module can overwrite it mid-flight, causing silent configuration drift, race conditions, and impossible-to-reproduce test failures.

### Real-World Analogy
A country's **Government** is a classic real-world Singleton. Regardless of how many citizens, courts, or agencies exist, there is only one official federal government at a time. Calling "The Government of X" does not spin up a brand-new government on every street corner; it routes every caller to the exact same single shared institution.

### Visual Problem -> Solution Diagram

**Before: Uncontrolled Instantiation & Global Chaos**

```mermaid
flowchart LR
    S1["OrderService"] -->|"new Config()"| C1["Config Instance 1"]
    S2["BillingService"] -->|"new Config()"| C2["Config Instance 2"]
    S3["InventoryService"] -->|"mutates"| G["Mutable Global Var"]
```

**After: Single Controlled Instance**

```mermaid
flowchart LR
    A1["OrderService"] -->|"GetInstance() / DI"| Single["Single Shared Instance\n(Private Constructor)"]
    A2["BillingService"] -->|"GetInstance() / DI"| Single
    A3["InventoryService"] -->|"GetInstance() / DI"| Single
```

### Applicability & Pattern Relations
- **Use when:** a class must have strictly one instance shared across all clients (e.g., hardware interface, connection pool, shared in-memory cache); you need stricter control over global variables (lazy initialization, thread safety); or via a DI container's `AddSingleton` lifetime.
- **Relations with Other Patterns:**
  - **Facade** can often be transformed into a **Singleton** because a single facade object is usually sufficient for an entire subsystem.
  - **Flyweight** would resemble Singleton if all shared states of objects were reduced to just one flyweight object—except Flyweight allows multiple immutable instances, whereas Singleton enforces one shared instance.
  - **Abstract Factory**, **Builder**, and **Prototype** can all be implemented as Singletons.

---

## 2. Visual Mental Model: GoF Singleton vs. DI Container Singleton

The critical distinction in modern engineering is **how** single-instance lifetime is enforced:

**Classic GoF Singleton (Antipattern)**

```mermaid
flowchart TD
    ConsumerA["OrderService"] -->|"Singleton.Instance"| GlobalInst["Global Singleton Instance\n(Private ctor, Static State)"]
    ConsumerB["PaymentService"] -->|"Singleton.Instance"| GlobalInst
    ConsumerA -.->|"Hidden Dependency"| GlobalInst
    ConsumerB -.->|"Hidden Dependency"| GlobalInst
```

**DI-Managed Singleton Lifetime (Production Wiring)**

```mermaid
flowchart TD
    Container["DI Container\n(IServiceCollection)"] -->|"1 Instance/App"| RealImpl["ConfigurationCache\n(Public ctor)"]
    RealImpl -.->|implements| Interface["IConfigurationCache"]
    ServiceA["OrderService\n(ctor injected)"] -->|uses| Interface
```

**DI-Managed Singleton Lifetime (Unit Test Isolation)**

```mermaid
flowchart TD
    TestRunner["Parallel Unit Test"] -->|injects| MockImpl["Mock<IConfigurationCache>\n(Test Double)"]
    MockImpl -.->|implements| Interface["IConfigurationCache"]
    ServiceA["OrderService\n(ctor injected)"] -->|uses| Interface
```

### Architectural Comparison: GoF Singleton vs. Static Class vs. DI Singleton

| Dimension | Classic GoF Singleton | Static Class (`static class`) | DI Container Singleton (`AddSingleton`) |
| :--- | :--- | :--- | :--- |
| **Instantiation** | Lazy on first `GetInstance()` | Eager/Lazy on first class access | Controlled by container (Startup or first resolve) |
| **Can Implement Interface?** | **Yes** | **No** (Static classes cannot implement interfaces) | **Yes** (Essential for loose coupling) |
| **Can Be Passed as Parameter?** | **Yes** (Passed as `object` or type) | **No** (Cannot be passed as instance reference) | **Yes** (Standard constructor injection) |
| **Polymorphism & Subtyping** | Limited (subclassing singletons is notoriously fragile) | **None** | **Full** (Any class implementing the interface) |
| **Unit Test Mockability** | **Extremely Poor** (State bleeds across tests) | **Impossible** without heavy shims or wrappers | **Trivial** (Pass a mock/stub in test ctor) |
| **Memory / GC Lifecycle** | Tied to `AppDomain` / process death | Tied to `AppDomain` / process death | Bound to DI container scope / disposable |

---

## 3. Code Implementation

Let us inspect thread-safe implementations across both languages, comparing the classic pattern with modern patterns.

````carousel
```python
from abc import ABC, abstractmethod
import threading
from typing import Any, Dict, Optional


# ---------------------------------------------------------
# Approach 1: Thread-Safe Metaclass Singleton (Reusable)
# ---------------------------------------------------------
class SingletonMeta(type):
  """Thread-safe Singleton Metaclass using Double-Checked Locking."""

  _instances: Dict[type, Any] = {}
  _lock: threading.Lock = threading.Lock()

  def __call__(cls, *args, **kwargs):
    # First check (without lock for performance)
    if cls not in cls._instances:
      with cls._lock:
        # Second check (with lock to prevent race condition)
        if cls not in cls._instances:
          instance = super().__call__(*args, **kwargs)
          cls._instances[cls] = instance
    return cls._instances[cls]


class ThreadSafeCache(metaclass=SingletonMeta):

  def __init__(self) -> None:
    # Notice: In naive metaclasses, __init__ runs every call.
    # But because instance creation is intercepted, we protect initialization:
    if not hasattr(self, "_initialized"):
      self._data: Dict[str, str] = {}
      self._initialized = True

  def set(self, key: str, value: str) -> None:
    self._data[key] = value

  def get(self, key: str) -> Optional[str]:
    return self._data.get(key)


# ---------------------------------------------------------
# Approach 2: Idiomatic Pythonic Singleton (Module-Level)
# ---------------------------------------------------------
# In Python, modules are cached in sys.modules upon first import.
# A module-level instance is already a lazy, thread-safe singleton.
# Example:
#   # config_manager.py
#   class _ConfigManager:
#       ...
#   config = _ConfigManager() # Imported elsewhere as: from config_manager import config


# ---------------------------------------------------------
# Approach 3: Modern Dependency Injection Alternative
# ---------------------------------------------------------
class IConfigService(ABC):

  @abstractmethod
  def get_setting(self, key: str) -> str:
    pass


class ProductionConfigService(IConfigService):

  def __init__(self) -> None:
    self._settings = {"Environment": "Production", "MaxRetries": "3"}

  def get_setting(self, key: str) -> str:
    return self._settings.get(key, "")


# Demonstration
if __name__ == "__main__":
  # 1. Metaclass singleton verification
  cache1 = ThreadSafeCache()
  cache2 = ThreadSafeCache()
  cache1.set("db_host", "cluster-primary.internal")

  print(f"Same singleton instance: {cache1 is cache2}")
  print(f"Cache retrieved: {cache2.get('db_host')}")

  # 2. Modern DI Container Lifetime Simulation
  container: Dict[str, IConfigService] = {
      "IConfigService": ProductionConfigService()
  }
  config1 = container["IConfigService"]
  config2 = container["IConfigService"]

  print(f"DI singletons identical: {config1 is config2}")
  print(f"DI Setting: {config1.get_setting('Environment')}")
```
<!-- slide -->
```csharp
using System;
using System.Collections.Concurrent;
using Microsoft.Extensions.DependencyInjection;

// ====================================================================
// Approach 1: Modern & Bulletproof: Lazy<T> (Recommended GoF Pattern)
// ====================================================================
public sealed class ThreadSafeCache
{
    // Lazy<T> handles thread safety, lazy instantiation, and CLR memory barriers natively
    private static readonly Lazy<ThreadSafeCache> _lazyInstance =
        new Lazy<ThreadSafeCache>(() => new ThreadSafeCache(), isThreadSafe: true);

    public static ThreadSafeCache Instance => _lazyInstance.Value;

    private readonly ConcurrentDictionary<string, string> _data = new();

    // Private constructor prevents external instantiation
    private ThreadSafeCache() { }

    public void Set(string key, string value) => _data[key] = value;

    public string? Get(string key) => _data.TryGetValue(key, out var val) ? val : null;
}

// ====================================================================
// Approach 2: Double-Checked Locking (Classic Interview Problem)
// ====================================================================
public sealed class DoubleCheckedLockingCache
{
    // volatile ensures memory barrier: reads/writes are not reordered by CPU/compiler
    private static volatile DoubleCheckedLockingCache? _instance;
    private static readonly object _padlock = new object();

    private DoubleCheckedLockingCache() { }

    public static DoubleCheckedLockingCache Instance
    {
        get
        {
            if (_instance == null) // First check (no lock)
            {
                lock (_padlock)
                {
                    if (_instance == null) // Second check (locked)
                    {
                        _instance = new DoubleCheckedLockingCache();
                    }
                }
            }
            return _instance;
        }
    }
}

// ====================================================================
// Approach 3: Modern Architectural Best Practice (AddSingleton DI)
// ====================================================================
public interface IConfigurationCache
{
    string GetSetting(string key);
}

// Plain, unencumbered class with public constructor - fully testable!
public class ConfigurationCache : IConfigurationCache
{
    public string GetSetting(string key) => key switch
    {
        "Environment" => "Production",
        "MaxRetries" => "3",
        _ => string.Empty
    };
}

public class Program
{
    public static void Main()
    {
        // 1. Verify Lazy<T> Singleton
        var cache1 = ThreadSafeCache.Instance;
        var cache2 = ThreadSafeCache.Instance;
        cache1.Set("db_host", "cluster-primary.internal");

        Console.WriteLine($"Same singleton instance: {ReferenceEquals(cache1, cache2)}");
        Console.WriteLine($"Cache retrieved: {cache2.Get("db_host")}");

        // 2. Modern ASP.NET Core DI Container Lifetime Registration
        var services = new ServiceCollection();
        
        // The container guarantees single instance without polluting class design!
        services.AddSingleton<IConfigurationCache, ConfigurationCache>();
        
        using var provider = services.BuildServiceProvider();
        var config1 = provider.GetRequiredService<IConfigurationCache>();
        var config2 = provider.GetRequiredService<IConfigurationCache>();

        Console.WriteLine($"DI singletons identical: {ReferenceEquals(config1, config2)}");
        Console.WriteLine($"DI Setting: {config1.GetSetting("Environment")}");
    }
}
```
````

**Expected Output (Both Languages):**
```text
Same singleton instance: True
Cache retrieved: cluster-primary.internal
DI singletons identical: True
DI Setting: Production
```

---

## 3A. Where It Is Used, Why It Exists & Progressive Buildup

### Where It Is Used (Real-World Systems & LLD Interviews)

| Domain / Ecosystem | Concrete Real-World Usage | LLD Interview Problem Where You Use It |
| :--- | :--- | :--- |
| **.NET BCL / ASP.NET Core** | `services.AddSingleton<T>()`, `IConfiguration`, `IHostEnvironment`, `StringComparer.OrdinalIgnoreCase`, `Array.Empty<T>()` | **Parking Lot / Elevator Controller:** Central `ParkingLotManager` or `ElevatorSystem` coordinator (via DI singleton lifetime). |
| **Python stdlib / FastAPI / Django** | `None`, `sys.modules`, `logging.getLogger(name)` (Multiton), FastAPI `functools.lru_cache` for `get_settings()`, SQLAlchemy `Engine` | **Rate Limiter / Feature Flag Store:** Single shared `TokenBucketRegistry` or `Settings` loaded once at startup. |
| **Go stdlib** | `sync.Once` (`once.Do(initDB)`), `http.DefaultClient`, `slog.Default()` | **Connection Pool / Logger:** Thread-safe lazy initialization of a database connection pool or structured logger. |
| **TypeScript / Node.js** | ES module singleton cache (`export const prisma = new PrismaClient()`), NestJS `@Injectable()` default singleton scope | **In-Memory Cache / Metrics Collector:** Shared `MetricsRegistry` or `RedisClient` wrapper across request handlers. |
| **Databases / Infrastructure** | Connection pool managers (HikariCP, `pgbouncer`), hardware device drivers, OS print spooler | **Vending Machine / ATM Controller:** Single hardware state coordinator preventing concurrent physical actuator conflicts. |

### Why It Is Used — The Step-by-Step Buildup (Before -> Pain -> Pattern)

Let's trace why engineers reach for Singleton (and then evolve it to DI-managed Singleton) by watching naive code break under real requirements.

#### Stage 0: Naive Code (Direct Instantiation Everywhere)

```python
# Stage 0: Every service creates its own ConfigLoader / ConnectionPool
class AppConfig:
    def __init__(self) -> None:
        # Simulates expensive disk/Vault read (200ms)
        self.settings = {"db_url": "postgres://prod:5432/app", "max_pool": "20"}

class OrderService:
    def process(self) -> str:
        cfg = AppConfig()  # Expensive re-load on every request!
        return cfg.settings["db_url"]
```

#### What Breaks as Requirements Grow
- **Requirement 2 (Latency & Resource Exhaustion):** Under 2,000 req/s, every `OrderService.process()` call re-reads Vault/disk and opens a new connection pool. Memory spikes, file descriptors exhaust (`EMFILE`), and p99 latency explodes.
- **Requirement 3 (Concurrency & Test Isolation):** You try a naive global `if _instance is None: _instance = AppConfig()`. Two threads enter `if _instance is None` simultaneously and create two pools. Worse, when you hardcode `AppConfig.get_instance()` inside `OrderService`, parallel unit tests cannot swap in a test database URL without mutating global state.

#### Step-by-Step Refactoring
1. **Step 1 (Centralize & Guard Creation):** Wrap creation in a thread-safe lock (`threading.Lock` + double-checked locking, `Lazy<T>`, or `sync.Once`) so only one `AppConfig` is ever built.
2. **Step 2 (Decouple via Interface + DI Lifetime):** Extract an `IConfigProvider` interface, make `AppConfig` a normal class with a public constructor, and let the DI container (or `lru_cache` / module wiring) enforce **one instance per process** in production while allowing fresh mocks in tests.

### Progressive Real-World Examples (More & More Typical Use Cases)

````carousel
```python
# Example A (Everyday Simple Case): Thread-Safe Settings Cache with lru_cache
from functools import lru_cache
from dataclasses import dataclass

@dataclass(frozen=True)
class AppSettings:
    env: str
    db_dsn: str
    pool_size: int = 20

@lru_cache(maxsize=1)
def get_settings() -> AppSettings:
    # Executed once per process; FastAPI/tests can call get_settings.cache_clear()
    return AppSettings(env="production", db_dsn="postgres://db.internal/orders")
```
<!-- slide -->
```go
// Example B (Production Backend / Middleware Case): Go sync.Once DB Pool
package db

import (
	"database/sql"
	"sync"
)

var (
	pool     *sql.DB
	poolOnce sync.Once
	initErr  error
)

func GetPool(dsn string) (*sql.DB, error) {
	poolOnce.Do(func() {
		pool, initErr = sql.Open("postgres", dsn)
		if initErr == nil {
			pool.SetMaxOpenConns(25)
		}
	})
	return pool, initErr
}
```
<!-- slide -->
```csharp
// Example C (Classic LLD Interview Problem): Parking Lot Coordinator (DI Singleton)
public interface IParkingLotCoordinator
{
    bool TryAssignSpot(string vehiclePlate, out string spotId);
}

public sealed class ParkingLotCoordinator : IParkingLotCoordinator
{
    private readonly object _gate = new();
    private readonly Queue<string> _freeSpots = new(new[] { "A1", "A2", "B1" });

    public bool TryAssignSpot(string vehiclePlate, out string spotId)
    {
        lock (_gate)
        {
            if (_freeSpots.Count > 0)
            {
                spotId = _freeSpots.Dequeue();
                return true;
            }
            spotId = string.Empty;
            return false;
        }
    }
}
// Registered in Program.cs: builder.Services.AddSingleton<IParkingLotCoordinator, ParkingLotCoordinator>();
```
````

---

## 4. Where You Already Use It

### In .NET / C#
- **`StringComparer.OrdinalIgnoreCase`:** A statically cached, immutable singleton instance that eliminates allocating new string comparers on every dictionary lookup.
- **`Array.Empty<T>()`:** Returns an internally cached 0-length heap allocation singleton to prevent garbage collector churn.
- **`HttpClient`:** Microsoft explicitly advises treating `HttpClient` as a long-lived singleton (or creating it via `IHttpClientFactory`) to prevent socket exhaustion caused by rapid disposal leaving sockets in `TIME_WAIT`.
- **`IConfiguration` and `IHostEnvironment` in ASP.NET Core:** Automatically registered as singletons in `WebApplication.CreateBuilder(args)`.

### In Python
- **`None` (`NoneType`):** `None` is a true singleton in Python. When you write `if x is None:`, you are testing memory identity (`id(x) == id(None)`) against Python's global singleton instance.
- **`sys.modules`:** When Python imports a module, it caches the compiled bytecode module object in `sys.modules`. Every subsequent `import foo` anywhere in the process returns the identical module singleton.
- **`logging.getLogger(name)`:** Functions as a **Multiton** (a dictionary of named singletons). Calling `getLogger("payment_service")` from five different files returns the identical logger instance.

---

## 5. Pitfalls and When Not to Use It

### 1. The Broken Double-Checked Lock (Missing `volatile`)
In C#, double-checked locking without the `volatile` keyword on the instance field can cause catastrophic race conditions. Without a memory barrier, modern CPUs and compilers can reorder instructions:
1. Memory is allocated for the instance.
2. The reference is assigned to `_instance`.
3. The constructor runs.

If Thread A executes steps 1 and 2, Thread B can perform the first null check, observe `_instance != null`, and access fields of a **partially constructed object**, throwing `NullReferenceException` in production.

### 2. State Contamination Across Unit Tests
When multiple unit tests run in parallel (e.g., xUnit or pytest-xdist), any test that writes to a Singleton mutates global state for all concurrently executing tests:

```text
Test 1: UserAdminTest -> Sets AppConfig.Instance.MaintenanceMode = true
Test 2 (Parallel): CheckoutTest -> Fails unexpectedly because MaintenanceMode is true!
```
To fix this, developers write brittle cleanup code (`AppConfig.Instance.Reset()`), creating test coupling.

### 3. Reflection and Deserialization Attacks
In C#, private constructors do not prevent instantiation via Reflection:
```csharp
var ctor = typeof(ThreadSafeLogger).GetConstructor(
    System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance,
    null, Type.EmptyTypes, null);
var rogueInstance = (ThreadSafeLogger)ctor!.Invoke(null); // Singleton violated!
```
Similarly, binary serialization creates a fresh instance unless the class implements custom deserialization hooks (e.g., `IObjectReference`).

---

## 6. Exercises & Practical Drills

### Drill 1: Spot the Thread-Safety Bug
Examine the following C# implementation. Why is it broken under concurrent load?

```csharp
public class InventoryManager
{
    private static InventoryManager? _instance;

    private InventoryManager() { }

    public static InventoryManager GetInstance()
    {
        if (_instance == null)
        {
            _instance = new InventoryManager();
        }
        return _instance;
    }
}
```

<details>
<summary>Answer</summary>

**Race condition:** This is naive lazy initialization without locking or memory barriers. If Thread 1 checks `_instance == null` and is pre-empted by the OS scheduler just before assigning `_instance`, Thread 2 can enter, also evaluate `_instance == null`, and instantiate the object. When Thread 1 resumes, it instantiates a second object. Two instances exist, causing lost updates and fragmented state.

**Remediation:** Use `Lazy<InventoryManager>` or static initialization:
```csharp
private static readonly Lazy<InventoryManager> _lazy = 
    new Lazy<InventoryManager>(() => new InventoryManager());
public static InventoryManager Instance => _lazy.Value;
```
</details>

### Drill 2: Refactoring a Static Singleton to Dependency Injection
Refactor this tightly coupled code so it can be thoroughly unit tested with mock data:

```csharp
public class OrderService
{
    public void PlaceOrder(decimal amount)
    {
        // Tight coupling to static singleton!
        PaymentGatewaySingleton.Instance.Charge(amount);
    }
}
```

<details>
<summary>Answer</summary>

Extract an interface and use constructor dependency injection:

```csharp
public interface IPaymentGateway
{
    void Charge(decimal amount);
}

public class OrderService
{
    private readonly IPaymentGateway _gateway;

    // Explicit dependency injection
    public OrderService(IPaymentGateway gateway)
    {
        _gateway = gateway ?? throw new ArgumentNullException(nameof(gateway));
    }

    public void PlaceOrder(decimal amount)
    {
        _gateway.Charge(amount);
    }
}

// In composition root (e.g., Program.cs):
// services.AddSingleton<IPaymentGateway, PaymentGatewayImpl>();
// Now unit tests can pass new Mock<IPaymentGateway>()!
```
</details>

---

## 7. Interview Questions & Model Answers

<details>
<summary><strong>1. Where would you use a Singleton? Give a real example. [BASIC]</strong></summary>

A Singleton is justified when a system requires strict centralized coordination over a single physical or logical resource to avoid contention, data corruption, or memory waste.

A prime real-world example is an **In-Memory Cache Manager** or a **Hardware Controller** (such as a serial port driver or printer spooler). If multiple instances of a serial port controller were instantiated, they would collide over the same operating system port handle.

Another common example is a **Database Connection Pool Manager**. The pool itself must be a single coordinator that rations out physical sockets to worker threads; having multiple connection pool objects would defeat the pool's maximum connection throttle and overwhelm the database. However, in modern practice, I always register that coordinator with a Singleton lifetime inside a Dependency Injection container rather than hardcoding a GoF static `Instance`.

</details>

<details>
<summary><strong>2. How do you make a Singleton thread-safe in C#? [SCENARIO]</strong></summary>

In modern C#, the gold standard is using **`System.Lazy<T>`**. You initialize a `private static readonly Lazy<MyClass> _lazy = new Lazy<MyClass>(() => new MyClass(), isThreadSafe: true);` and expose it via `public static MyClass Instance => _lazy.Value;`. `Lazy<T>` is thread-safe by default, executes lazily on first access, guarantees memory barriers, and is highly optimized by the runtime.

The second approach is **Static Initialization** (`public static readonly MyClass Instance = new MyClass();`). The .NET Common Language Runtime (CLR) guarantees that static initializers execute before any static field is accessed, and the runtime handles thread safety without requiring explicit locks.

The third, historic approach is **Double-Checked Locking**. You mark the static instance field as `volatile` to prevent CPU instruction reordering, acquire a `lock (_padlock)` only if the instance is null, and verify the instance is still null inside the synchronized block before calling `new`. While valid, `Lazy<T>` has superseded double-checked locking in production.

</details>

<details>
<summary><strong>3. How do you write a Singleton in Python? [SCENARIO]</strong></summary>

There are three primary approaches in Python, depending on the architecture:

1. **The Idiomatic Pythonic Way (Module-Level Singleton):** Python modules are singletons by design. When a module is imported for the first time, its code is executed and the resulting module object is cached in `sys.modules`. Instantiating a class at the module top level and importing that variable elsewhere gives you lazy, thread-safe single-instance semantics with zero boilerplate.
2. **Metaclass Singleton:** You define a custom `SingletonMeta(type)` class that overrides `__call__`. Inside `__call__`, you implement double-checked locking using a `threading.Lock()` to intercept class instantiation. Classes that require singleton behavior simply declare `class MyService(metaclass=SingletonMeta):`.
3. **Overriding `__new__`:** You override the class's `__new__` method to check an internal class attribute `_instance`. However, this approach has a famous trap: Python's runtime invokes `__init__` on every call to `MyClass()`, even if `__new__` returns an existing instance, requiring extra guarding inside `__init__`.

</details>

<details>
<summary><strong>4. What is the difference between a Singleton and a static class? [BASIC]</strong></summary>

While both enforce single-point access, they have profound architectural differences:

1. **Interface Implementation:** A Singleton is a genuine object that can implement interfaces (e.g., `public class Cache : ICache`). A `static class` cannot implement interfaces or inherit from any class other than `object`.
2. **Passability:** A Singleton instance can be passed as a parameter to methods, stored in collections, or injected via constructor dependency injection. A static class is not an object; it cannot be passed as an argument or manipulated polymorphically.
3. **Lifecycle & Loading:** A Singleton can defer its instantiation until explicitly requested (lazy loading) or be disposed via `IDisposable`. A static class is loaded and initialized automatically by the runtime when the class is first accessed and cannot be torn down or garbage-collected independently of the application domain.
4. **Testability:** A Singleton can be abstracted behind an interface for unit test mocking; static classes hardcode dependencies into calling code, making isolation impossible without third-party bytecode profilers.

</details>

<details>
<summary><strong>5. Why is Singleton called an anti-pattern? [TRICKY]</strong></summary>

Singleton is labeled an antipattern because it fundamentally introduces **hidden global state** into an object-oriented codebase.

First, it violates the **Single Responsibility Principle**: a class becomes responsible for its domain behavior *and* managing its own lifetime across the process.

Second, it creates **hidden temporal coupling**. When a method calls `UserContext.Instance.CurrentUser`, that dependency is invisible from the class constructor signature. Callers cannot know what the method requires without reading its internal implementation line by line.

Third, it **destroys automated unit testing**. Parallel unit test runners execute multiple test methods simultaneously across threads. If test A sets `Configuration.Instance.Timeout = 5000` and test B modifies it to `100`, the tests intermittently fail due to shared mutable memory contamination.

Fourth, it promotes **tight coupling**, making it nearly impossible to swap implementations without refactoring every consumer.

</details>

<details>
<summary><strong>6. What is the difference between the Singleton pattern and `AddSingleton` in ASP.NET Core? [BASIC]</strong></summary>

The Gang of Four Singleton pattern is a **creational design pattern enforced by class design**; `AddSingleton` in ASP.NET Core is a **service lifetime managed by an Inversion of Control (IoC) container**.

In the classic GoF pattern, the class itself enforces single-instance restriction by making its constructor private and hardcoding a static `Instance` property. This pollutes the class with lifecycle management and forces consumers to couple directly to the concrete class.

In contrast, with `AddSingleton<IService, ServiceImpl>()`:
- The class `ServiceImpl` remains a regular, decoupled class with a `public` constructor and no static fields. It can be instantiated freely in unit tests via `new ServiceImpl()`.
- The DI container takes sole responsibility for creating exactly one instance during application bootstrap and injecting that instance into constructors that request `IService`.
- The application gains all benefits of a single shared instance (memory conservation, centralized state) while maintaining total loose coupling, interface abstraction, and seamless mockability in unit tests.

</details>

---

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Singleton: A Decorator That Keeps One Instance](/practice/code/singleton-class-decorator/):** one object, one constructor run, and a reset for tests.
- **[Singleton: Lazy Creation With a Double Check](/practice/code/singleton-lazy-holder/):** create on first use, once, even when two callers race.
- **[Singleton: Shared Settings That Tests Can Override](/practice/code/singleton-overridable-settings/):** shared state that a test can change for one block and always put back.

More practice on the same ideas:

- **[Lifetime Container (Singleton)](/practice/code/lifetime-container/):** one shared instance, created on demand.
- **[Make the Order Service Testable](/practice/code/lld-testable-order-service/):** replace a global with an injected dependency.
- **[Thread-Safe Ledger with Locks & Lock Ordering](/practice/code/python-thread-safe-counter-and-lock/):** protect shared state.
- **[Order Processor with Injected Parts](/practice/code/order-processor-di/):** the alternative to a singleton.

For more practice, take the full quiz set [Design patterns: Singleton](/practice/quiz/lld-pattern-singleton/) (16 questions).

---

## Try it

Run this: `__new__` returns one object, and a lock keeps creation thread-safe. Then redraw it in [LLD Studio](/tools/lld-studio/); the [track hub](../README.md) has the pattern-choice drills.

```python
import threading

class Settings:
    _inst, _lock = None, threading.Lock()
    def __new__(cls):
        if cls._inst is None:
            with cls._lock:
                if cls._inst is None:            # double-checked
                    cls._inst = super().__new__(cls)
        return cls._inst

assert Settings() is Settings()
```

---

## What you'd say in two minutes

> "A singleton guarantees one instance with a global access point. I can write it thread-safe, but I usually avoid the classic form because it hides a dependency and shared mutable state, so tests pollute each other. Instead I register the class with a singleton lifetime in the DI container, so there is still one instance but callers receive it through the constructor and a test can pass a fake."

## One-page cheat sheet

```text
SINGLETON   1 instance + global access      private ctor / __new__
Thread-safe  C#: Lazy<T> | static readonly   Py: module-level object | lock
Smells: hidden dependency, shared state in tests, hard to mock
Prefer: DI AddSingleton<IFoo,Foo>() (lifetime) over the pattern
Static class != Singleton (no interface, no injection)
Python idiom: a module IS a singleton
```

---

## Check yourself

> [!check]
> - I can write a thread-safe singleton
> - I can explain why a global instance hurts testing
> - I can replace it with a DI container singleton lifetime
> - I can say when one instance is truly required
> - I can name the hidden-dependency trade-off

> [!cheatsheet] Singleton — Master Cheat Sheet
> ### 1. Core Mechanisms & Thread Safety
> - **C# Gold Standard:** `Lazy<T>` (thread-safe by default) or `static readonly` CLR initialization; double-checked locking requires `volatile` to prevent instruction reordering.
> - **Python Idioms:** Module-level instance (cached in `sys.modules`), metaclass with `threading.Lock`, or `__new__` (watch out: `__init__` still runs on every call).
> - **DI Alternative:** `AddSingleton<IService, ServiceImpl>()` gives one shared instance without private constructors or global static access.
>
> ### 2. Interview Verification Checklist
> - [ ] Explain why classic GoF Singleton hides dependencies and leaks mutable state across parallel unit tests
> - [ ] Contrast Singleton object (can implement interfaces, be injected, lazy-loaded) with a `static` class
> - [ ] Note Reflection and deserialization bypasses on private constructors
> - [ ] Recommend DI singleton lifetime over global `Instance` unless coordinating a single physical/OS resource

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Singleton Quiz](/practice/quiz/lld-dp-02-singleton/).

<details>
<summary><strong>1. Why is naive lazy initialization (<code>if (_instance == null) _instance = new ...</code>) broken under concurrency?</strong></summary>

Two threads can both evaluate <code>_instance == null</code> as true before either finishes creating the object, resulting in two separate instances and lost or corrupted state.
</details>

<details>
<summary><strong>2. Why must the instance field be marked <code>volatile</code> in C# double-checked locking?</strong></summary>

Without <code>volatile</code>, CPU/compiler instruction reordering can assign the memory reference to <code>_instance</code> before the constructor finishes, letting another thread read a partially constructed object.
</details>

<details>
<summary><strong>3. What is the main difference between GoF Singleton and <code>AddSingleton</code> in ASP.NET Core?</strong></summary>

GoF Singleton forces the class itself to hide its constructor and expose a global static <code>Instance</code>. <code>AddSingleton</code> keeps the class a normal injectable type with a public constructor while the DI container manages its single-instance lifetime.
</details>

<details>
<summary><strong>4. Why does a global mutable Singleton hurt parallel unit tests?</strong></summary>

Tests share the same in-memory instance, so one test mutating configuration or state contaminates concurrent or subsequent tests and forces brittle reset hooks.
</details>

<details>
<summary><strong>5. How does Python's import system naturally provide singleton semantics?</strong></summary>

Python caches imported module objects in <code>sys.modules</code>, so instantiating an object at module top level and importing it gives a single shared instance across the process.
</details>

<details>
<summary><strong>6. What is the key architectural difference between a Singleton and a <code>static</code> class in C#?</strong></summary>

A Singleton is an object instance that can implement interfaces, be passed as a parameter, and be lazily initialized or disposed, whereas a <code>static</code> class cannot implement interfaces or be injected polymorphically.
</details>

---

## Summary

- **Intent vs. anti-pattern:** Singleton ensures one instance, but global static access creates hidden dependencies, temporal coupling, and test state contamination.
- **Thread-safe creation:** Use `Lazy<T>` or `static readonly` in C#, and module-level singletons or lock-guarded metaclasses/`__new__` in Python.
- **Double-checked locking trap:** Omitting `volatile` in C# allows another thread to observe a half-constructed instance.
- **Modern preference:** Keep classes normal and injectable behind an interface, and let the composition root or DI container (`AddSingleton`) manage the single-instance lifetime.

## Go deeper on the site

- [25.1 · How to Answer Any Design Pattern Question](../01-how-to-answer-any-pattern-question/README.md): the previous lecture
- [25.3 · Factory Method and Simple Factory](../03-factory-method-and-simple-factory/README.md): the next lecture
- [Track 25 overview](../README.md)

## Further reading

- [Microsoft Learn: Thread-Safe Singleton Pattern in C#](https://learn.microsoft.com/en-us/previous-versions/msp-n-p/ff650316(v=pandp.10))
- [Jon Skeet: Implementing the Singleton Pattern in C#](https://csharpindepth.com/articles/singleton)
- [Python 3 Documentation: Customizing Class Creation & Metaclasses](https://docs.python.org/3/reference/datamodel.html#metaclasses)
- [Martin Fowler: Inversion of Control Containers and the Dependency Injection Pattern](https://martinfowler.com/articles/injection.html)
- [Refactoring.Guru: Singleton Pattern](https://refactoring.guru/design-patterns/singleton)


## Next

**[25.3 · Factory Method and Simple Factory](../03-factory-method-and-simple-factory/README.md)**: a factory so callers stop writing `new`.
