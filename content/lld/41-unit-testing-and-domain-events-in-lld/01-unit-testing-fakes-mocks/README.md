> **Track:** [41 · Unit Testing & Domain Events](../README.md) · **Part 1 of 2**

# 41.1 · Designing for Testability: Fakes, Stubs, Mocks & Clocks

> **Prerequisites:** [19 · API Library Design & DI](../../19-api-library-design-and-di/README.md)  
> **Reading time:** ~25 minutes

> [!TIP]
> **Golden Rule:** Never call `time.time()`, `DateTimeOffset.UtcNow`, `random.random()`, or `new HttpClient()` directly inside domain logic—inject a **`Clock`** and use **in-memory Fakes** so your entire test suite runs deterministically in **< 5 milliseconds**.

---

## Why Naive Tests Break in Production

### The "2 AM Flaky `time.sleep(1.1)` & Brittle Mock" Incident

A payments platform's CI pipeline failed randomly 15% of the time, blocking urgent hotfixes for hours:

1. **Non-Deterministic Wall-Clock Time:** `TokenBucket.allow()` called `time.monotonic()` directly. To test rate-limit refill, the test suite used `time.sleep(1.1)`. On busy CI runners with CPU throttling, the OS sometimes woke up late or jittered, causing boundary assertions (`assert tb.allow() is False`) to fail sporadically—and slowing the suite to 45 seconds.
2. **Over-Mocking Internals:** Another team used `unittest.mock.patch` / `Moq.Verify(..., Times.Exactly(2))` on private helper methods. Every harmless refactor broke 30 unit tests even when external behavior was 100% correct.
3. **Global Shared State:** A singleton in-memory cache wasn't reset between tests, causing Test B to pass only when Test A ran before it (`pytest` randomization failed!).
4. **The Verified Fix:**
   - Inject an explicit `Clock` (`Protocol` / `IClock`) into `TokenBucket` and `SystemClock` in production. Tests pass `FakeClock` and call `clock.advance(1.0)` in **0.001ms**.
   - Prefer **In-Memory Fakes** (`FakeUserRepository` backed by a `dict`) over brittle Mocks for stateful collaborators.
   - Instantiate fresh Fakes per test case—zero shared mutable globals.

| Test Double | Purpose | State? | Best Used For |
| :--- | :--- | :--- | :--- |
| **Dummy** | Passed to satisfy signature, never used | No | Required logger/config in unrelated test |
| **Stub** | Returns canned answers to calls | Minimal | `StubPaymentGateway(returns=False)` |
| **Fake** | Working in-memory implementation | **Yes** | `FakeClock`, `FakeOrderRepo` (real behavior!) |
| **Mock** | Verifies exact method calls & arguments | No | Outbound side-effects (`EmailSender` called once) |

---

## First-Principles Mental Model: Hexagonal Seams & Determinism

A unit test is only trustworthy if it is **Fast, Isolated, Repeatable, Self-Validating, and Timely (FIRST)**. Every external non-deterministic source—**time, randomness, network, filesystem, database**—must sit behind an explicit **interface/Protocol seam** injected into the constructor:

- **Time Seam (`Clock` / `IClock`)**: Turns `sleep(60)` into `clock.advance(60)` (instant, zero flakiness).
- **Storage Seam (`Repository` / `IRepository`)**: Turns slow Dockerized Postgres tests into `FakeRepository` (tests real query/save semantics without mocking SQL strings).
- **Randomness Seam (`Random` / `IDice`)**: Turns probabilistic logic into deterministic seeded sequences.

**Time Seam (`IClock`):**

```mermaid
flowchart TD
    SVC["RateLimiter(Clock, IUserRepo)"] -->|"clock.now()"| CLK["Clock / IClock"]
    CLK -.->|"Production"| SYS["SystemClock (monotonic / UtcNow)"]
    CLK -.->|"Unit Test"| FAKE["FakeClock (advance +60s in 0ms)"]

    style SVC fill:#1e3a5f,stroke:#60a5fa,color:#f8fafc
    style CLK fill:#312e81,stroke:#a78bfa,color:#f8fafc
    style SYS fill:#78350f,stroke:#fbbf24,color:#f8fafc
    style FAKE fill:#065f46,stroke:#34d399,color:#f8fafc
```

**Storage Seam (`IUserRepo`):**

```mermaid
flowchart TD
    SVC["RateLimiter(Clock, IUserRepo)"] -->|"repo.get(id)"| REPO["IUserRepo"]
    REPO -.->|"Production"| PG["PostgresUserRepo"]
    REPO -.->|"Unit Test"| F_REPO["FakeUserRepo (in-memory dict)"]

    style SVC fill:#1e3a5f,stroke:#60a5fa,color:#f8fafc
    style REPO fill:#312e81,stroke:#a78bfa,color:#f8fafc
    style PG fill:#78350f,stroke:#fbbf24,color:#f8fafc
    style F_REPO fill:#065f46,stroke:#34d399,color:#f8fafc
```

```mermaid
sequenceDiagram
    autonumber
    participant Test as Unit Test
    participant Clock as FakeClock
    participant TB as TokenBucket(cap=1, rate=1/s)

    Test->>Clock: FakeClock(t=100.0)
    Test->>TB: allow() -> reads t=100.0
    TB-->>Test: True (tokens: 0.0)
    Test->>TB: allow() -> reads t=100.0
    TB-->>Test: False (bucket empty)
    Test->>Clock: advance(1.0) -> t=101.0
    Test->>TB: allow() -> reads t=101.0 (refills +1.0)
    TB-->>Test: True (Deterministic!)
```

---

## Full Production Implementation (Python & C#)

### Python (`3.12+`)

```python
from __future__ import annotations

from dataclasses import dataclass
import time
from typing import Protocol


class Clock(Protocol):
    def now(self) -> float: ...


class SystemClock:
    def now(self) -> float:
        return time.monotonic()


class FakeClock:
    def __init__(self, start: float = 0.0) -> None:
        self._now = start

    def now(self) -> float:
        return self._now

    def advance(self, seconds: float) -> None:
        if seconds < 0:
            raise ValueError("Cannot move time backwards")
        self._now += seconds


@dataclass(frozen=True)
class ApiKey:
    key_id: str
    capacity: int
    refill_per_sec: float


class ApiKeyRepo(Protocol):
    def get(self, key_id: str) -> ApiKey | None: ...


class FakeApiKeyRepo:
    """In-memory Fake repository: behaves like a real store without a DB."""

    def __init__(self, keys: list[ApiKey] | None = None) -> None:
        self._data: dict[str, ApiKey] = {k.key_id: k for k in (keys or [])}

    def save(self, key: ApiKey) -> None:
        self._data[key.key_id] = key

    def get(self, key_id: str) -> ApiKey | None:
        return self._data.get(key_id)


class TokenBucket:
    def __init__(self, capacity: int, refill_per_sec: float, clock: Clock) -> None:
        if capacity <= 0 or refill_per_sec <= 0:
            raise ValueError("capacity and refill_per_sec must be positive")
        self.capacity = float(capacity)
        self.tokens = float(capacity)
        self.rate = refill_per_sec
        self.clock = clock
        self.last = clock.now()

    def allow(self) -> bool:
        now = self.clock.now()
        elapsed = max(0.0, now - self.last)
        self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)
        self.last = now
        if self.tokens >= 1.0:
            self.tokens -= 1.0
            return True
        return False


if __name__ == "__main__":
    clk = FakeClock(100.0)
    repo = FakeApiKeyRepo([ApiKey("k-1", capacity=1, refill_per_sec=1.0)])
    cfg = repo.get("k-1")
    assert cfg is not None

    tb = TokenBucket(cfg.capacity, cfg.refill_per_sec, clk)
    assert tb.allow() is True
    assert tb.allow() is False
    clk.advance(0.5)
    assert tb.allow() is False
    clk.advance(0.5)
    assert tb.allow() is True
    print("Deterministic TokenBucket + FakeRepo tests passed in <1ms!")
```

### C# (`12 / .NET 8+`)

```csharp
using System;
using System.Collections.Generic;

public interface IClock
{
    DateTimeOffset UtcNow { get; }
}

public sealed class SystemClock : IClock
{
    public DateTimeOffset UtcNow => DateTimeOffset.UtcNow;
}

public sealed class FakeClock : IClock
{
    public DateTimeOffset UtcNow { get; private set; }

    public FakeClock(DateTimeOffset start) => UtcNow = start;

    public void Advance(TimeSpan delta)
    {
        if (delta < TimeSpan.Zero)
            throw new ArgumentOutOfRangeException(nameof(delta), "Cannot rewind clock.");
        UtcNow += delta;
    }
}

public sealed record ApiKey(string KeyId, int Capacity, double RefillPerSec);

public interface IApiKeyRepo
{
    ApiKey? Get(string keyId);
}

public sealed class FakeApiKeyRepo : IApiKeyRepo
{
    private readonly Dictionary<string, ApiKey> _data = new();

    public void Save(ApiKey key) => _data[key.KeyId] = key;

    public ApiKey? Get(string keyId) =>
        _data.TryGetValue(keyId, out var k) ? k : null;
}

public sealed class TokenBucket
{
    private readonly double _capacity;
    private readonly double _ratePerSec;
    private readonly IClock _clock;
    private double _tokens;
    private DateTimeOffset _last;

    public TokenBucket(int capacity, double ratePerSec, IClock clock)
    {
        if (capacity <= 0 || ratePerSec <= 0)
            throw new ArgumentOutOfRangeException(nameof(capacity));
        _capacity = capacity;
        _tokens = capacity;
        _ratePerSec = ratePerSec;
        _clock = clock;
        _last = clock.UtcNow;
    }

    public bool Allow()
    {
        var now = _clock.UtcNow;
        double elapsed = Math.Max(0.0, (now - _last).TotalSeconds);
        _tokens = Math.Min(_capacity, _tokens + elapsed * _ratePerSec);
        _last = now;

        if (_tokens >= 1.0)
        {
            _tokens -= 1.0;
            return true;
        }
        return false;
    }
}
```

---

## Production Anti-Patterns & Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Using `time.sleep()` in unit tests** | Slow CI pipelines and flaky failures under CPU load | Inject `Clock` / `IClock` and advance `FakeClock` instantaneously |
| **Using `datetime.now()` for elapsed time** | NTP clock skew or DST jumps cause negative `elapsed` | Use `time.monotonic()` in `SystemClock` (or `Stopwatch.GetTimestamp` in .NET) |
| **Mocking repositories with `Verify()`** | Tests break on any internal refactor despite identical output | Use a stateful in-memory `FakeRepository` backed by a `dict` |
| **Monkey-patching globals (`@patch`)** | Breaks under parallel test runners (`pytest -n auto`) | Use constructor Dependency Injection (`Clock`, `Gateway`, `Repo`) |

---

## Exercises & Interview Follow-Ups

1. **Easy — Fake vs. Mock:**
   When should you prefer an in-memory **Fake** over a **Mock**?
   <details><summary>Show Solution</summary>
   Prefer an in-memory **Fake** (`FakeRepo`, `FakeClock`) for stateful collaborators because it tests real state transitions (e.g., save then query) without brittle call-order assertions. Reserve **Mocks** for fire-and-forget outbound side-effects (e.g., verifying an alert email was dispatched).
   </details>

2. **Medium — .NET 8 `TimeProvider`:**
   In .NET 8+, Microsoft introduced `System.TimeProvider` and `FakeTimeProvider`. How does it improve on a custom `IClock`?
   <details><summary>Show Solution</summary>
   `TimeProvider` is built into the .NET 8 BCL and abstracts both `GetUtcNow()`, `GetTimestamp()` (monotonic), and `CreateTimer(...)`—so even `Task.Delay` and periodic timers can be driven deterministically by `FakeTimeProvider` in unit tests!
   </details>

3. **Hard / Architecture — Testing Concurrency Without `sleep`:**
   How do you deterministically test a thread-safe `TokenBucket` or `BookingService` for race conditions without sprinkling `time.sleep()`?
   <details><summary>Show Solution</summary>
   Use synchronization barriers (`threading.Barrier(N)` in Python / `Barrier` in C#) so $N$ worker threads line up and hit `allow()` or `book()` at the exact same instant, and assert that invariants hold (e.g., exactly `capacity` requests succeed and `N - capacity` fail).
   </details>

---

**Next:** [41.2 · Domain Events & In-Process Mediator](../02-domain-events-and-mediator/README.md)
