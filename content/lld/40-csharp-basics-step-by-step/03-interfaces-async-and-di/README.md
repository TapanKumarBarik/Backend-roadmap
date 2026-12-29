> **Track:** [40 · C# Basics Step-by-Step](../README.md) · **Part 3 of 3**

# 40.3 · Interfaces, `async/await` & Dependency Injection

<!-- hero: lld -->
**Low-Level Design · Lecture 40.3 · 25 minutes** · Prerequisites: [40.2 · Collections, LINQ & Generics](../02-collections-linq-and-generics/README.md).

> [!sixty]
> 1. An `interface` is a contract: code depends on `IPaymentGateway`, so a test can pass a fake and production a real gateway.
> 2. Constructor injection: a class **receives** its dependencies instead of creating them with `new`.
> 3. DI lifetimes: transient (new each time), scoped (one per request), singleton (one per process); a singleton must not hold a scoped service.
> 4. An `async` method runs until its first `await`, then gives the thread back; never block on `.Result` or `.Wait()`.
> 5. Pass a `CancellationToken` through every async call and check it at safe points; cancelling is cooperative.

> [!TIP]
> **Study pack** · [Related dependency injection cases · PDF](/notes/lld-study-pack/dotnet-backend-interviews.pdf)

## Roadmap

The last lecture of the C# ramp-up covers what a service class is made of: an **interface** it depends on, a **constructor** that receives it, a **container** that builds the whole graph, and `async` code that can be cancelled. **The judged problems run in Python and need no `async`**: each is the Python version of one of these ideas.

After this lecture you will be able to:

- depend on an interface and receive it through the constructor
- write a fake that implements the interface for a test
- name the three DI lifetimes and the captive-dependency bug
- explain what `await` does to the thread and why `.Result` can deadlock
- pass and check a `CancellationToken`

> [!key] **Depend on an interface, receive it in the constructor, let the container choose the lifetime, and never block on a `Task`.** A fake in a test and a real class in production are the same to the caller.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** Run the C# puzzle below with `dotnet run file.cs`, then move `Console.WriteLine("after call")` below the `await` and predict the order before you run it.

## A puzzle: what prints first after an await, and where a cancel lands

An `async` method is called and not yet awaited, and a batch loop is cancelled in the middle. In which order do the lines print, and which items finish?

```csharp
using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public static class Program
{
    static async Task<int> WorkAsync(string name)
    {
        Console.WriteLine($"{name} start");
        await Task.Delay(20);
        Console.WriteLine($"{name} end");
        return name.Length;
    }

    static List<int> Process(int[] items, CancellationTokenSource cts)
    {
        var done = new List<int>();
        foreach (var item in items)
        {
            cts.Token.ThrowIfCancellationRequested();
            if (item == 2) cts.Cancel();
            done.Add(item * 10);
        }
        return done;
    }

    public static async Task Main()
    {
        var t = WorkAsync("job");
        Console.WriteLine("after call");
        var n = await t;
        Console.WriteLine(n);

        var cts = new CancellationTokenSource();
        try
        {
            Process(new[] { 1, 2, 3 }, cts);
        }
        catch (OperationCanceledException)
        {
            Console.WriteLine("cancelled, token=" + cts.IsCancellationRequested);
        }
        var cts2 = new CancellationTokenSource();
        Console.WriteLine(string.Join(",", Process(new[] { 1, 3 }, cts2)));
    }
}
```

<details>
<summary>Answer</summary>

```text
job start
after call
job end
3
cancelled, token=True
10,30
```

`WorkAsync("job")` runs **synchronously** up to its first `await`, so `job start` prints first, then the method returns an unfinished `Task` and the caller prints `after call`. `job end` only prints after the delay, when `await t` resumes. In the loop, item `2` calls `Cancel()` but still finishes its own work; the **next** check, before item `3`, throws `OperationCanceledException`, so the catch prints `cancelled, token=True`. With a token that is never cancelled the loop returns `10,30`. (Run with .NET 10 using `dotnet run file.cs`.)

</details>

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

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers. The lecture code is C#, but the judged problems run in Python: each statement says it is the Python version of the idea.

- **[C# Interface and Fake in Python: A Payment Service You Can Test](/practice/code/csharp40-fake-gateway/):** a service that receives its gateway, and a fake gateway that records calls.
- **[C# DI in Python: A Tiny Container With Lifetimes](/practice/code/csharp40-di-container/):** transient, scoped and singleton services, with cycles and captive dependencies rejected.
- **[C# CancellationToken in Python: Stop a Batch Between Items](/practice/code/csharp40-cancellation-token/):** a source, a token, a linked source and a batch loop that stops between items.

More practice on the same ideas:

- **[Lifetime Container (Singleton)](/practice/code/lifetime-container/):** a small container with lifetimes.
- **[Static: Replace the Clock You Cannot Control](/practice/code/static-injected-clock/):** a dependency passed in so a test can control it.

For more practice, take the full quiz set [Design patterns: dependency injection and inversion of control](/practice/quiz/lld-pattern-dependency-injection/) (16 questions).

## What you'd say in two minutes

> "I make the service depend on an interface like IPaymentGateway and pass it in through the constructor, so production gets the real gateway and a test gets a fake that records calls. The DI container decides lifetimes: transient is new each time, scoped is one per request and singleton is one per process, and a singleton must never capture a scoped service. An async method runs until its first await and then frees the thread, so I never call .Result or .Wait, which can starve or deadlock the pool. I pass a CancellationToken down and check it between units of work, because cancellation is cooperative."

## One-page cheat sheet

```text
interface IPaymentGateway { bool Charge(string orderId, long cents); }
class CheckoutService(IPaymentGateway gateway)      <- constructor injection
AddTransient<T>  new each time     AddScoped<T>  one per request/scope
AddSingleton<T>  one per process   singleton -> scoped = captive dependency (bug)
async Task<T>: runs to the first await, then returns a Task
await, never .Result / .Wait()      async void only for UI event handlers
CancellationToken ct: pass it down, ct.ThrowIfCancellationRequested() between items
Test: FakePaymentGateway records calls and plays scripted answers
```

---

## Check yourself

> [!cheatsheet] C# Interfaces, `async/await` & DI — Master Cheat Sheet
> ### 1. Interfaces, Lifetimes & Async
> - **Constructor Injection:** Depend on `IPaymentGateway`, not a concrete class; pass it via the constructor so tests can supply `FakePaymentGateway`.
> - **DI Lifetimes:** `Transient` (new per resolve), `Scoped` (one per request/scope), `Singleton` (one per process). A `Singleton` injecting a `Scoped` service is a **Captive Dependency** bug.
> - **Non-Blocking `async/await`:** An `async` method runs synchronously until its first `await`, then yields the thread. Never block on `.Result` or `.Wait()` (causes thread-pool starvation and deadlocks).
> - **Cooperative Cancellation:** Pass `CancellationToken ct = default` down every async call and check `ct.ThrowIfCancellationRequested()` between work items.
>
> ### 2. Design & Interview Checklist
> - [ ] Use `Task.FromResult(...)` in synchronous fakes instead of `async` to avoid state-machine allocations
> - [ ] Use `IHttpClientFactory` instead of `new HttpClient()` per request to prevent socket exhaustion
> - [ ] Never `await` a `ValueTask<T>` more than once
> - [ ] Enable DI scope validation in development to catch captive dependencies at startup

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question C# Interfaces, Async & DI Quiz](/practice/quiz/lld-sys-40-03-csharp-interfaces-di/).

<details>
<summary><strong>1. Why should a service receive <code>IPaymentGateway</code> through its constructor rather than calling <code>new StripeGateway()</code>?</strong></summary>

Constructor injection decouples the service from the concrete implementation, allowing unit tests to pass an in-memory fake without network calls and letting the DI container manage lifetimes.
</details>

<details>
<summary><strong>2. What is a "Captive Dependency" bug in .NET Dependency Injection?</strong></summary>

When a longer-lived service (like a <code>Singleton</code>) injects a shorter-lived service (like a <code>Scoped</code> <code>DbContext</code>), capturing it for the lifetime of the application and causing concurrency/stale-state bugs.
</details>

<details>
<summary><strong>3. Why should you never call <code>.Result</code> or <code>.Wait()</code> on a <code>Task</code> inside async application code?</strong></summary>

Blocking a thread while waiting for an async <code>Task</code> can exhaust the thread pool under load and deadlock if the continuation needs the blocked synchronization context.
</details>

<details>
<summary><strong>4. How does <code>CancellationToken</code> stop an in-progress batch loop?</strong></summary>

Cancellation is <strong>cooperative</strong>: the caller triggers <code>cts.Cancel()</code>, and the worker periodically checks <code>ct.ThrowIfCancellationRequested()</code> (or passes <code>ct</code> to async I/O) to exit cleanly between items.
</details>

<details>
<summary><strong>5. Why does a fake like <code>FakePaymentGateway</code> use <code>Task.FromResult(true)</code> instead of marking the method <code>async</code>?</strong></summary>

When a method performs no <code>await</code>, <code>Task.FromResult</code> returns an already-completed <code>Task</code> without allocating a compiler-generated async state machine.
</details>

<details>
<summary><strong>6. What is the one strict rule when returning <code>ValueTask&lt;T&gt;</code> for synchronous-fast-path methods?</strong></summary>

A <code>ValueTask&lt;T&gt;</code> may only be <code>await</code>ed <strong>once</strong>—never await it twice or access <code>.Result</code> before completion.
</details>

---

## Summary

- **Dependency inversion:** Depend on interfaces via constructor injection so production and test doubles are interchangeable.
- **Lifetime discipline:** Match `Transient`, `Scoped`, and `Singleton` lifetimes carefully and never let a singleton capture a scoped service.
- **Async all the way:** Use `await` rather than `.Result`/`.Wait()`, and prefer `Task.FromResult` in synchronous fakes.
- **Cooperative cancellation:** Thread `CancellationToken` through every async boundary and check it at safe points.

> [!check]
> - I can depend on an interface and receive it through the constructor
> - I can write a fake that implements the interface for a test
> - I can name the three DI lifetimes and the captive-dependency bug
> - I can explain what `await` does to the thread and why `.Result` can deadlock
> - I can pass and check a `CancellationToken`

## Go deeper on the site

- [40.2 · Collections, LINQ & Generics](../02-collections-linq-and-generics/README.md): the previous lecture
- [Track 40 overview](../README.md)

## Further reading

- [Microsoft Learn: asynchronous programming with async and await](https://learn.microsoft.com/en-us/dotnet/csharp/asynchronous-programming/)
- [Microsoft Learn: dependency injection in .NET](https://learn.microsoft.com/en-us/dotnet/core/extensions/dependency-injection)
- [Microsoft Learn: interfaces in C#](https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/types/interfaces)
- [Microsoft Learn: cancellation in managed threads](https://learn.microsoft.com/en-us/dotnet/standard/threading/cancellation-in-managed-threads)

## Next

**[Back to the track overview](../README.md)**: pick the next track.
