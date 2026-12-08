> **Track:** [40 · C# Basics Step-by-Step](../README.md) · **Part 3 of 3**

# 40.3 · Interfaces, `async/await` & Dependency Injection

> **Prerequisites:** [40.2 · Collections, LINQ & Generics](../02-collections-linq-and-generics/README.md)  
> **Reading time:** ~25 minutes

> [!TIP]
> **Golden Rule:** Program to **`interface` + constructor injection** (`IPaymentGateway`), propagate **`CancellationToken`** through every `async Task` boundary, and **never** call `.Result` or `.Wait()` on a `Task` (sync-over-async deadlocks thread pools).

---

## Why Naive Async & Coupling Break in Production

### The "Sync-Over-Async Thread-Pool Starvation" Outage

An ASP.NET Core checkout API collapsed under moderate Black Friday traffic (only 300 req/s) with **504 Gateway Timeouts**, despite CPU sitting at 12%:

1. **Sync-Over-Async Deadlock / Starvation:** A legacy helper called `_gateway.ChargeAsync(cents).Result` synchronously inside an HTTP request handler. Each blocked thread held a .NET ThreadPool worker hostage while waiting for an I/O completion callback. Under load, the ThreadPool exhausted its worker threads and queued new requests for 30+ seconds.
2. **Missing `CancellationToken`:** Even when clients disconnected after 5 seconds, downstream Stripe HTTP calls kept running to completion, wasting sockets and charging abandoned checkouts.
3. **Hardcoded `new HttpClient()`:** Creating `new HttpClient()` per `StripeGateway` instance exhausted OS ephemeral ports (`TIME_WAIT` socket exhaustion).
4. **The Verified Fix:**
   - Use **`async Task<T>` all the way down**—never `.Result` or `.Wait()`.
   - Accept `CancellationToken ct = default` on every async interface method.
   - Register `IPaymentGateway` via **Dependency Injection** (`AddHttpClient<IPaymentGateway, StripeGateway>()`).

| Concept | Python (`3.12+`) | C# (`12 / .NET 8+`) | Production Rule |
| :--- | :--- | :--- | :--- |
| **Contract** | `class Gateway(Protocol):` | `public interface IPaymentGateway` | Prefix interfaces with `I` |
| **Async Return Type** | `async def charge(...) -> bool` | `Task<bool> ChargeAsync(..., CancellationToken ct)` | Suffix methods with `Async` |
| **Concurrent Fan-Out** | `asyncio.gather(a(), b())` | `await Task.WhenAll(a, b)` | Never `await` independent I/O sequentially |
| **DI Registration** | FastAPI `Depends(...)` / constructor | `services.AddScoped<I, Impl>()` | Never `new` I/O clients in domain services |
| **Cancellation** | `asyncio.CancelledError` | `CancellationToken` | Pass `ct` to every DB/HTTP call |

---

## First-Principles Mental Model: Cooperative Async & DI Lifetimes

`async/await` in both Python (`asyncio`) and C# (`.NET Task`) is **cooperative concurrency**, not OS multithreading:

1. When you `await` an I/O operation (network socket, DB query), the thread is **immediately returned to the ThreadPool** to serve other requests.
2. When the OS signals I/O completion (via `epoll` / `kqueue` / IOCP), a ThreadPool worker resumes the state machine right after the `await`.
3. Calling `.Result` or `.Wait()` **blocks** that worker thread synchronously—defeating the entire purpose of `async` and starving the ThreadPool.

Meanwhile, .NET's built-in **Dependency Injection** container manages three lifetimes:
- **`Transient`**: New instance every time it's requested (stateless lightweight helpers).
- **`Scoped`**: One instance per HTTP request / unit of work (e.g., `DbContext`, `OrderService`).
- **`Singleton`**: One instance for the entire process lifetime (e.g., `MemoryCache`, `IClock`).

```mermaid
flowchart TD
    DI["DI Container (Program.cs)"] -->|"Injects IPaymentGateway"| SVC["CheckoutService"]
    SVC -->|"await ChargeAsync(cents, ct)"| GW["IPaymentGateway"]
    GW -.->|"Prod (AddHttpClient)"| STRIPE["StripeGateway"]
    GW -.->|"Test (In-Memory)"| FAKE["FakePaymentGateway"]

    style DI fill:#312e81,stroke:#a78bfa,color:#f8fafc
    style SVC fill:#1e3a5f,stroke:#60a5fa,color:#f8fafc
    style GW fill:#065f46,stroke:#34d399,color:#f8fafc
    style STRIPE fill:#78350f,stroke:#fbbf24,color:#f8fafc
    style FAKE fill:#14532d,stroke:#4ade80,color:#f8fafc
```

**Step 1: Non-Blocking Async I/O**

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant API as CheckoutService
    participant GW as IPaymentGateway

    Client->>API: PayAsync(4900, ct)
    API->>GW: await ChargeAsync(4900, ct)
    Note over API,GW: Thread released to ThreadPool during I/O!
```

**Step 2: Cancellation vs. Completion**

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant API as CheckoutService
    participant GW as IPaymentGateway

    alt Client disconnects early
        Client--xAPI: Cancel signal (ct.IsCancellationRequested)
        GW-->>API: Throws OperationCanceledException
    else Payment succeeds
        GW-->>API: true
        API-->>Client: PaymentResult(Success: true)
    end
```

---

## Side-by-Side Production Code (Python & C#)

### Python (`3.12+`)

```python
from __future__ import annotations

import asyncio
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class PaymentReceipt:
    order_id: str
    charged_cents: int
    succeeded: bool


class PaymentGateway(Protocol):
    async def charge(self, order_id: str, cents: int) -> bool: ...


class FraudChecker(Protocol):
    async def is_safe(self, order_id: str, cents: int) -> bool: ...


class FakePaymentGateway:
    def __init__(self, should_succeed: bool = True) -> None:
        self.should_succeed = should_succeed
        self.charged_cents: list[int] = []

    async def charge(self, order_id: str, cents: int) -> bool:
        await asyncio.sleep(0)
        self.charged_cents.append(cents)
        return self.should_succeed


class FakeFraudChecker:
    async def is_safe(self, order_id: str, cents: int) -> bool:
        await asyncio.sleep(0)
        return cents < 1_000_000


class CheckoutService:
    def __init__(self, gateway: PaymentGateway, fraud: FraudChecker) -> None:
        self._gateway = gateway
        self._fraud = fraud

    async def pay(self, order_id: str, cents: int) -> PaymentReceipt:
        if cents <= 0:
            raise ValueError("cents must be positive")
        if not await self._fraud.is_safe(order_id, cents):
            return PaymentReceipt(order_id, cents, succeeded=False)
        ok = await self._gateway.charge(order_id, cents)
        return PaymentReceipt(order_id, cents, succeeded=ok)


async def main() -> None:
    gw = FakePaymentGateway()
    svc = CheckoutService(gw, FakeFraudChecker())
    receipt = await svc.pay("ORD-42", 4900)
    print(receipt, "ledger:", gw.charged_cents)


if __name__ == "__main__":
    asyncio.run(main())
```

### C# (`12 / .NET 8+`)

```csharp
using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public sealed record PaymentReceipt(string OrderId, int ChargedCents, bool Succeeded);

public interface IPaymentGateway
{
    Task<bool> ChargeAsync(string orderId, int cents, CancellationToken ct = default);
}

public interface IFraudChecker
{
    Task<bool> IsSafeAsync(string orderId, int cents, CancellationToken ct = default);
}

public sealed class FakePaymentGateway : IPaymentGateway
{
    private readonly bool _shouldSucceed;
    public List<int> ChargedCents { get; } = new();

    public FakePaymentGateway(bool shouldSucceed = true) => _shouldSucceed = shouldSucceed;

    public Task<bool> ChargeAsync(string orderId, int cents, CancellationToken ct = default)
    {
        ct.ThrowIfCancellationRequested();
        ChargedCents.Add(cents);
        return Task.FromResult(_shouldSucceed);
    }
}

public sealed class CheckoutService
{
    private readonly IPaymentGateway _gateway;
    private readonly IFraudChecker _fraud;

    public CheckoutService(IPaymentGateway gateway, IFraudChecker fraud)
    {
        _gateway = gateway ?? throw new ArgumentNullException(nameof(gateway));
        _fraud = fraud ?? throw new ArgumentNullException(nameof(fraud));
    }

    public async Task<PaymentReceipt> PayAsync(
        string orderId,
        int cents,
        CancellationToken ct = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(orderId);
        if (cents <= 0)
            throw new ArgumentOutOfRangeException(nameof(cents), "Amount must be positive.");

        if (!await _fraud.IsSafeAsync(orderId, cents, ct).ConfigureAwait(false))
            return new PaymentReceipt(orderId, cents, Succeeded: false);

        bool ok = await _gateway.ChargeAsync(orderId, cents, ct).ConfigureAwait(false);
        return new PaymentReceipt(orderId, cents, Succeeded: ok);
    }
}
```

---

## Production Anti-Patterns & Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Calling `.Result` or `.Wait()` on `Task`** | ThreadPool starvation and deadlocks under load | Use `await` asynchronously all the way up the call stack |
| **`async void` methods** | Unhandled exceptions crash the entire process | Always return `Task` or `Task<T>` (only UI event handlers use `async void`) |
| **Ignoring `CancellationToken`** | Timed-out requests keep consuming DB/HTTP resources | Accept `CancellationToken ct = default` and forward it to every I/O call |
| **`new HttpClient()` per request** | `SocketException` from ephemeral port exhaustion | Use `IHttpClientFactory` (`services.AddHttpClient<...>`) via DI |

---

## Exercises & Interview Follow-Ups

1. **Easy — `Task.FromResult` vs `async`:**
   Why did `FakePaymentGateway.ChargeAsync` use `return Task.FromResult(_shouldSucceed);` instead of `public async Task<bool>`?
   <details><summary>Show Solution</summary>
   Because `FakePaymentGateway` performs no `await`! Marking a method `async` instructs the compiler to generate a state-machine struct/class. `Task.FromResult` avoids that state-machine allocation when returning an already-computed value.
   </details>

2. **Medium — DI Lifetimes (`Transient`, `Scoped`, `Singleton`):**
   What happens if a **`Singleton`** service injects a **`Scoped`** `DbContext` in ASP.NET Core?
   <details><summary>Show Solution</summary>
   That is a **Captive Dependency** bug! The `DbContext` (designed to live for one HTTP request) gets captured by the `Singleton` and lives forever, causing concurrency crashes and stale entity tracking. .NET's DI container throws `InvalidOperationException` on startup in `Development` if scope validation is enabled.
   </details>

3. **Hard / Architecture — `ValueTask<T>` vs `Task<T>`:**
   When should a high-throughput library (like a cache or parser) return `ValueTask<T>` instead of `Task<T>`, and what is its one strict rule?
   <details><summary>Show Solution</summary>
   Use `ValueTask<T>` when a method completes **synchronously 95%+ of the time** (e.g., an in-memory cache hit) to avoid heap-allocating a `Task<T>` object. The strict rule: a `ValueTask<T>` may only be `await`ed **once**—never `await` it twice or call `.Result` before completion.
   </details>

---

**Back to track:** [40 · C# Basics Step-by-Step](../README.md)
