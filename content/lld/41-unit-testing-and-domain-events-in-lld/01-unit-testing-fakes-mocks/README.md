> **Track:** [41 · Unit Testing & Domain Events](../README.md) · **Part 1 of 2**

# 41.1 · Designing for Testability: Fakes, Stubs, Mocks & Clocks

<!-- hero: lld -->
**Low-Level Design · Lecture 41.1 · 25 minutes** · Prerequisites: [19 · API Library Design & DI](../../19-api-library-design-and-di/README.md).

> [!sixty]
> 1. A trustworthy test is fast and repeatable; time, randomness, the network and files are what make a test flaky.
> 2. Put each of them behind a small seam (a `Clock`, a repository interface, a random function) and pass it in through the constructor.
> 3. A **fake** is a working in-memory version (`FakeClock`, `FakeRepo`); a **stub** returns canned answers; a **spy** or **mock** records calls so a test can check them.
> 4. Prefer fakes for things that hold state; use a mock only for an outgoing side effect (an email sent once). Mocking internals breaks on every refactor.
> 5. Make a fresh double in each test, with no shared global state.

> [!TIP]
> **Study pack** · [Case 41.01 · Expiry without sleeping · PDF](/notes/lld-study-pack/lld-machine-coding-extensions.pdf)

## Roadmap

A test that sleeps, rolls a real die or calls the network is a test that fails on a busy build machine. This lecture shows how to find those hidden inputs, put each one behind a **small seam** and pass it in, and which kind of test double to use for which job. **The lecture shows C# and Python; the judged problems run in Python.**

After this lecture you will be able to:

- name the sources of flaky tests: time, randomness, network and files
- put each of them behind a seam and inject it through the constructor
- tell a dummy, a stub, a fake, a spy and a mock apart
- test time-based code with a fake clock, without sleeping
- say when a fake is better than a mock

> [!key] **Every hidden input goes behind a seam you pass in.** Time becomes a `Clock`, randomness a function, storage a repository; then a test hands over a fake and runs in microseconds.

<!-- play: lld-solid-coupling-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `RateLimiter(Clock)` with `SystemClock` and `FakeClock` and mark the one line that changed when the clock was injected.

## A puzzle: a rate limiter tested with a clock we move by hand

A token bucket (capacity 2, refilling 1 token per second) asks an injected clock for the time. The test calls `allow()`, moves a fake clock, and calls it again. What does each line print, and how long does the test really take?

```python
class FakeClock:
    def __init__(self):
        self.t = 0.0

    def now(self):
        return self.t

    def advance(self, seconds):
        self.t += seconds


class Bucket:
    def __init__(self, clock, capacity, per_second):
        self.clock, self.capacity, self.rate = clock, capacity, per_second
        self.tokens = capacity
        self.last = clock.now()

    def allow(self):
        now = self.clock.now()
        self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.rate)
        self.last = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False


clock = FakeClock()
b = Bucket(clock, capacity=2, per_second=1)
print([b.allow() for _ in range(3)])
clock.advance(0.5)
print(b.allow())
clock.advance(0.5)
print(b.allow())
clock.advance(100)
print([b.allow() for _ in range(3)])
print(clock.now())
```

<details>
<summary>Answer</summary>

```text
[True, True, False]
False
True
[True, True, False]
101.0
```

The bucket starts with `2` tokens: two calls pass and the third is refused (`[True, True, False]`). After `0.5` seconds only half a token has come back, so the next call is refused (`False`); after another `0.5` seconds there is one whole token (`True`). A `100`-second wait does not give `100` tokens: the bucket is capped at its capacity of `2`, so again two pass and the third is refused. The fake clock ended at `101.0` seconds, and the whole run took no real time at all, because nothing slept.

</details>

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

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Testability: A Fake Clock and a TTL Cache That Uses It](/practice/code/test41-fake-clock-ttl/):** a FakeClock tests can move by hand and a cache that asks it for the time.
- **[Testability: Write a Spy Test Double](/practice/code/test41-spy-double/):** a double that records calls, plays scripted answers and failures, and checks its calls.
- **[Testability: Retry With Backoff, Tested Without Waiting](/practice/code/test41-retry-injected-sleep/):** a retry helper that gets its sleep function as an argument.

More practice on the same ideas:

- **[Static: Replace the Clock You Cannot Control](/practice/code/static-injected-clock/):** a clock passed in instead of a global one.
- **[Make the Retry Client Testable](/practice/code/lld-testable-retry-client/):** refactor a client so a test controls sleep, jitter and the network.

For more practice, take the full quiz set [Python interview: testing with pytest, fixtures and mocking](/practice/quiz/python-interview-testing-pytest-mocking/) (16 questions).

## What you'd say in two minutes

> "A flaky test usually has a hidden input: the clock, a random number, the network or a file. I put each behind a small seam and inject it, so production passes SystemClock and a test passes a FakeClock I can advance by hand, which turns a sleep of sixty seconds into one line that takes no time. For things that hold state I prefer a fake, a small working in-memory version, over a mock, and I use a mock or spy only to check an outgoing side effect like an email sent once. Each test builds its own doubles, so there is no shared global state."

## One-page cheat sheet

```text
Hidden inputs:  time, randomness, network, files, database
Seam: small interface/function, passed in through the constructor
Dummy   fills a parameter, never used        Stub  canned answers
Fake    working in-memory version (stateful) Spy   records calls
Mock    verifies calls and arguments
Prefer fakes for state (FakeClock, FakeRepo); mocks for outgoing side effects only
FakeClock.advance(60) replaces sleep(60);  retry(op, sleep=fake_sleep) checks delays as data
Never: patch private methods, share doubles between tests, assert on wall-clock time
```

---

## Check yourself

> [!cheatsheet] Designing for Testability — Master Cheat Sheet
> ### 1. Seams & Test Doubles
> - **Hidden Inputs:** Time, randomness, network, filesystem, and global state cause flaky tests. Put each behind a small seam (`Clock` / `TimeProvider`, `Repo`, `sleep` fn) and inject via the constructor.
> - **Five Test Doubles:** **Dummy** (fills a param), **Stub** (canned answers), **Fake** (working in-memory version like `FakeClock`/`FakeRepo`), **Spy** (records calls), **Mock** (verifies expected calls).
> - **Fakes Over Mocks:** Prefer stateful fakes for repositories and clocks so tests survive internal refactoring; reserve mocks/spies for verifying outgoing side effects (e.g., email sent once).
> - **No `sleep()` in Tests:** Advance `FakeClock.advance(60)` in 0ms and inject `fake_sleep` into retry helpers to assert backoff delays as data.
>
> ### 2. Design & Interview Checklist
> - [ ] Use `time.monotonic()` (or `Stopwatch.GetTimestamp` / `TimeProvider`) for elapsed-time math, never wall-clock `datetime.now()`
> - [ ] Create fresh test doubles per test with zero shared global state
> - [ ] Avoid `@patch` on internals when constructor injection can pass a clean seam
> - [ ] Test concurrency races deterministically with `threading.Barrier(N)` rather than `time.sleep()`

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Unit Testing, Fakes & Mocks Quiz](/practice/quiz/lld-sys-41-01-unit-testing-fakes/).

<details>
<summary><strong>1. What are the four main hidden inputs that make unit tests slow or flaky?</strong></summary>

System time, randomness, network calls, and filesystem/database I/O. Putting each behind an injected seam makes tests fast and deterministic.
</details>

<details>
<summary><strong>2. What is the difference between a Fake and a Mock?</strong></summary>

A <strong>Fake</strong> is a lightweight, working in-memory implementation (like <code>FakeRepo</code> or <code>FakeClock</code>) that maintains real state, whereas a <strong>Mock</strong> (or Spy) records and asserts specific method calls and arguments.
</details>

<details>
<summary><strong>3. Why should you prefer a <code>FakeRepository</code> over mocking repository calls with <code>Verify()</code>?</strong></summary>

Mocks that assert internal call sequences break whenever you refactor implementation details even if behaviour is unchanged. A stateful fake tests real save-and-query behaviour cleanly.
</details>

<details>
<summary><strong>4. How do you test a 60-second TTL cache or token bucket refill without waiting 60 seconds in CI?</strong></summary>

Inject a <code>Clock</code> seam (<code>SystemClock</code> in production, <code>FakeClock</code> in tests) and call <code>fake_clock.advance(60)</code> to jump time instantaneously.
</details>

<details>
<summary><strong>5. Why is <code>time.monotonic()</code> (or .NET <code>TimeProvider.GetTimestamp()</code>) better than <code>datetime.now()</code> for measuring elapsed time?</strong></summary>

Wall-clock time can jump backward or forward due to NTP sync or DST, producing negative elapsed durations. Monotonic clocks only tick forward.
</details>

<details>
<summary><strong>6. How can you test a thread-safe <code>TokenBucket</code> for race conditions without <code>time.sleep()</code>?</strong></summary>

Use a <code>threading.Barrier(N)</code> so $N$ worker threads align and call <code>allow()</code> at the exact same instant, then assert that exact invariants (e.g., at most <code>capacity</code> allowed) hold.
</details>

---

## Summary

- **Inject seams for hidden inputs:** Abstract time, randomness, sleep, and I/O behind small interfaces passed through the constructor.
- **Instant time & retries:** `FakeClock` and injected `sleep` functions test TTLs, rate limits, and backoff schedules in microseconds.
- **Fakes for state, mocks for side effects:** Use in-memory fakes for stateful collaborators and spies/mocks only for outbound notifications or calls.
- **Deterministic concurrency:** Test race conditions with synchronization `Barrier`s and fresh per-test doubles, never `time.sleep()` or shared globals.

> [!check]
> - I can name the sources of flaky tests: time, randomness, network and files
> - I can put each of them behind a seam and inject it through the constructor
> - I can tell a dummy, a stub, a fake, a spy and a mock apart
> - I can test time-based code with a fake clock, without sleeping
> - I can say when a fake is better than a mock

## Go deeper on the site

- [41.2 · Domain Events & In-Process Mediator](../02-domain-events-and-mediator/README.md): the next lecture
- [Track 41 overview](../README.md)

## Further reading

- [Python docs: `unittest.mock` (Mock, patch, call assertions)](https://docs.python.org/3/library/unittest.mock.html)
- [Martin Fowler: Mocks Aren't Stubs](https://martinfowler.com/articles/mocksArentStubs.html)
- [Microsoft Learn: `TimeProvider`, the built-in clock seam in .NET](https://learn.microsoft.com/en-us/dotnet/api/system.timeprovider)

## Next

**[41.2 · Domain Events & In-Process Mediator](../02-domain-events-and-mediator/README.md)**: domain events, an in-process bus, and a mediator for commands.
