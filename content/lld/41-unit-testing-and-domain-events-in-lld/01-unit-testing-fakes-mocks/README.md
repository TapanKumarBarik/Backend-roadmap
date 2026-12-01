> **Track:** [41 · Unit Testing & Domain Events](../README.md) · **Part 1 of 2**

# 41.1 · Designing for Testability: Fakes, Stubs, Mocks & Clocks

> **Prerequisites:** [19 · API Library Design & DI](../19-api-library-design-and-di/README.md)  
> **Reading time:** ~25 minutes

> [!NOTE]
> **In one line:** Never call `time.time()` or `new HttpClient()` directly inside domain logic—inject a **`Clock`** and use **in-memory Fakes** so tests run deterministically in 1ms.

```mermaid
flowchart LR
    SVC["RateLimiter(Clock, Store)"] --> CLK["IClock.UtcNow()"]
    CLK -.-> SYS["SystemClock (Prod)"]
    CLK -.-> FAKE["FakeClock (Test: advance +60s!)"]
```

## Python (`pytest` / `unittest` + FakeClock)

```python
from typing import Protocol


class Clock(Protocol):
    def now(self) -> float: ...


class FakeClock:
    def __init__(self, t: float = 0.0) -> None:
        self._t = t

    def now(self) -> float:
        return self._t

    def advance(self, seconds: float) -> None:
        self._t += seconds


class TokenBucket:
    def __init__(self, capacity: int, refill_per_sec: float, clock: Clock) -> None:
        self.capacity = float(capacity)
        self.tokens = float(capacity)
        self.rate = refill_per_sec
        self.clock = clock
        self.last = clock.now()

    def allow(self) -> bool:
        now = self.clock.now()
        self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.rate)
        self.last = now
        if self.tokens >= 1.0:
            self.tokens -= 1.0
            return True
        return False


if __name__ == "__main__":
    clk = FakeClock(100.0)
    tb = TokenBucket(1, 1.0, clk)
    assert tb.allow() is True
    assert tb.allow() is False
    clk.advance(1.0)
    assert tb.allow() is True
    print("Deterministic time test passed!")
```

## C# (`FakeClock`)

```csharp
using System;

public interface IClock { DateTimeOffset UtcNow { get; } }
public sealed class FakeClock : IClock
{
    public DateTimeOffset UtcNow { get; private set; }
    public FakeClock(DateTimeOffset start) => UtcNow = start;
    public void Advance(TimeSpan delta) => UtcNow += delta;
}
```

## Interview Follow-Ups
1. **Fake vs. Mock—when should you prefer a Fake?**
   <details><summary>Show Answer</summary>Prefer an in-memory **Fake** (`FakeRepo`, `FakeClock`) for stateful collaborators because it tests real behavior without brittle call-order assertions.</details>

---

**Next:** [41.2 · Domain Events & In-Process Mediator](../02-domain-events-and-mediator/README.md)
