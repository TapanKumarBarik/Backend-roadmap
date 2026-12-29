> **Track:** [36 · Logging Framework & Notification Service](../README.md) · **Part 1 of 2**

# 36.1 · Logging Framework (Levels, Appenders & Formatters)

<!-- hero: lld -->
**Low-Level Design · Lecture 36.1 · 25 minutes** · Prerequisites: [06 · Creational](../../06-creational-patterns/README.md), [08 · Behavioral I (Strategy)](../../08-behavioral-patterns-i/README.md), [09 · Behavioral II (Chain of Responsibility)](../../09-behavioral-patterns-ii/README.md).

> [!sixty]
> 1. **Gate first**: compare the level before building anything; a dropped line should cost almost nothing.
> 2. Pass a **function** for expensive messages so it only runs if the line will be kept.
> 3. Put formatted lines in a **bounded queue**; when it is full, drop and count, never block the request.
> 4. Formatters (text, JSON) and appenders (console, file) are separate strategies.
> 5. Keep a `dropped` counter so loss is visible, not silent.

> [!TIP]
> **Study pack** · [Case 36.01 · Logging without wasted work · PDF](/notes/lld-study-pack/lld-machine-coding-extensions.pdf)

## Roadmap

A logger looks trivial until it sits on a hot path. The interview version is "design a logging framework": levels, formatters, appenders, and the question every strong answer reaches, **what happens when the sink is slow**. This lecture builds the pipeline and gates the cost.

After this lecture you will be able to:

- separate level filtering, formatting and delivery
- avoid building a message that will be dropped
- put a bounded queue between the caller and a slow sink
- count dropped lines so loss is visible
- add a new sink without touching application code

> [!key] **Gate first, format second, deliver last.** A dropped line should cost almost nothing, and a slow sink must never block the caller.

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** Read the puzzle at the top and predict its output before you open the answer.


## A puzzle: a debug line that cost nothing, and a queue that said no

A logger at `INFO` with a queue of size 2 gets a `DEBUG` line that builds a big JSON string, then an `INFO` line with the same builder, then two more lines. How often is the builder called and what is kept?

```python
import json
from collections import deque

LEVELS = {"DEBUG": 10, "INFO": 20, "ERROR": 40}


class Logger:
    def __init__(self, min_level, capacity):
        self.min = LEVELS[min_level]
        self.queue = deque()
        self.capacity = capacity
        self.dropped = 0

    def log(self, level, msg):
        if LEVELS[level] < self.min:
            return False
        text = msg() if callable(msg) else msg          # lazy: built only if it will be used
        if len(self.queue) >= self.capacity:
            self.dropped += 1                            # backpressure: drop, never block the caller
            return False
        self.queue.append(f"{level} {text}")
        return True


calls = []


def costly():
    calls.append(1)
    return json.dumps({"cart": list(range(5))})


log = Logger("INFO", capacity=2)
print(log.log("DEBUG", costly), len(calls))
print(log.log("INFO", costly), len(calls))
print(log.log("INFO", "second"), log.log("ERROR", "third"), log.dropped)
print(list(log.queue))
```

<details>
<summary>Answer</summary>

```text
False 0
True 1
True False 1
['INFO {"cart": [0, 1, 2, 3, 4]}', 'INFO second']
```

The `DEBUG` call returns `False` and the builder ran `0` times: the gate stopped it before any work. The `INFO` call runs the builder once (`True 1`). A second `INFO` is accepted, but the `ERROR` line finds the queue full, so it returns `False` and `dropped` becomes `1` (`True False 1`). The queue holds the two kept lines. The caller never waited.

</details>

---

---

## 1. Visual Mental Model: The Logging Pipeline

**Step 1: Level Gate, Formatting & Async Enqueue**

```mermaid
flowchart TD
    CALL["logger.log(level, msg_or_fn)"] --> LVL(["level >= min_level?"])
    LVL -- No --> DROP["Drop Immediately (Zero Allocation)"]
    LVL -- Yes --> FMT["Formatter Strategy (Text / JSON)"]
    FMT --> Q["Bounded Async Queue"]

    classDef fast fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef mid fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;

    class DROP,CALL fast;
    class LVL,FMT,Q mid;
```

**Step 2: Sink Fan-Out**

```mermaid
flowchart LR
    Q["Bounded Async Queue"] --> APP1["ConsoleAppender"]
    Q --> APP2["RotatingFileAppender"]
    Q --> APP3["Kafka / OTel Sink"]

    classDef mid fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef warn fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;

    class Q mid;
    class APP1,APP2,APP3 warn;
```

---

## 2. Production War Story: The Synchronous File-Lock Stampede

### The Incident
A checkout microservice logged every request synchronously through a `FileAppender` protected by a global `threading.Lock`:
1. During a routine cloud storage maintenance window, disk `fsync()` latency on `/var/log/checkout.log` spiked from `0.2ms` to `350ms`.
2. Because `Logger.log()` held `_lock` while calling `file.write()` + `flush()`, all 200 HTTP worker threads piled up waiting for the single mutex.
3. Simultaneously, developers had written `logger.debug(f"Cart dump: {json.dumps(cart)}")`—burning 18% CPU serializing megabyte-sized carts even though `min_level` was `INFO` and every `DEBUG` line was discarded.
4. Request p99 latency jumped from `18ms` to `12s`, triggering cascading health-check failures.

```mermaid
sequenceDiagram
    autonumber
    participant Req as 200 HTTP Workers
    participant Logger as Synchronous Logger (_lock)
    participant Disk as Slow Disk / NFS Sink

    Req->>Logger: logger.info("order_created")
    Logger->>Logger: Acquire global _lock
    Logger->>Disk: write() + flush() (Stalls 350ms!)
    Note over Req,Logger: 199 other HTTP threads block on _lock!
    Disk-->>Logger: Ack after 350ms
    Logger-->>Req: Release _lock -> Health Checks Timeout (503)
```

### The Verified Fix
1. **Decouple Caller Threads with an `AsyncAppender`:** Enqueue formatted lines into a bounded ring buffer / `queue.Queue(maxsize=10_000)` with a background flusher thread. If the queue fills up, drop low-severity logs and increment a `logs_dropped_total` metric rather than stalling checkout traffic.
2. **Lazy Message Evaluation:** Accept `Callable[[], str]` (or `Func<string>` in C#) or check `is_enabled(LogLevel.DEBUG)` before serializing payloads.

---

## 3. Production Implementation (Python & C#)

### Python: Thread-Safe `Logger` + `AsyncAppender` + Lazy Evaluation

```python
from __future__ import annotations
from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime, timezone
from enum import IntEnum
import json
import queue
import threading
from typing import Callable


class LogLevel(IntEnum):
    DEBUG = 10
    INFO = 20
    WARN = 30
    ERROR = 40


@dataclass(frozen=True)
class LogRecord:
    level: LogLevel
    message: str
    timestamp: str


class Formatter(ABC):
    @abstractmethod
    def format(self, rec: LogRecord) -> str: ...


class JsonFormatter(Formatter):
    def format(self, rec: LogRecord) -> str:
        return json.dumps({"ts": rec.timestamp, "level": rec.level.name, "msg": rec.message})


class Appender(ABC):
    @abstractmethod
    def append(self, formatted: str) -> None: ...


class ConsoleAppender(Appender):
    def append(self, formatted: str) -> None:
        print(formatted)


class AsyncAppender(Appender):
    """Non-blocking bounded queue drained by a dedicated background thread."""

    def __init__(self, inner: Appender, max_queue_size: int = 10_000) -> None:
        self._inner = inner
        self._q: queue.Queue[str | None] = queue.Queue(maxsize=max_queue_size)
        self.dropped_count = 0
        self._worker = threading.Thread(target=self._drain, daemon=True)
        self._worker.start()

    def append(self, formatted: str) -> None:
        try:
            self._q.put_nowait(formatted)
        except queue.Full:
            self.dropped_count += 1

    def _drain(self) -> None:
        while (line := self._q.get()) is not None:
            self._inner.append(line)
            self._q.task_done()

    def close(self) -> None:
        self._q.put(None)
        self._worker.join(timeout=2.0)


class Logger:
    def __init__(self, min_level: LogLevel, formatter: Formatter, appenders: list[Appender]) -> None:
        self.min_level = min_level
        self.formatter = formatter
        self.appenders = appenders
        self._lock = threading.Lock()

    def is_enabled(self, level: LogLevel) -> bool:
        return level >= self.min_level

    def log(self, level: LogLevel, message: str | Callable[[], str]) -> None:
        if not self.is_enabled(level):
            return
        text = message() if callable(message) else message
        rec = LogRecord(level, text, datetime.now(timezone.utc).isoformat())
        line = self.formatter.format(rec)
        with self._lock:
            for app in self.appenders:
                app.append(line)


if __name__ == "__main__":
    async_console = AsyncAppender(ConsoleAppender(), max_queue_size=1024)
    log = Logger(LogLevel.INFO, JsonFormatter(), [async_console])
    log.log(LogLevel.DEBUG, lambda: "expensive serialization skipped")
    log.log(LogLevel.INFO, "server started")
    async_console.close()
```

### C#: `ILogFormatter`, `ILogAppender`, and `Channel<string>` Async Sink

```csharp
using System;
using System.Collections.Generic;
using System.Text.Json;
using System.Threading.Channels;
using System.Threading.Tasks;

public enum LogLevel { Debug = 10, Info = 20, Warn = 30, Error = 40 }
public sealed record LogRecord(LogLevel Level, string Message, DateTimeOffset Timestamp);

public interface ILogFormatter { string Format(LogRecord record); }
public sealed class JsonLogFormatter : ILogFormatter
{
    public string Format(LogRecord r) =>
        JsonSerializer.Serialize(new { r.Timestamp, Level = r.Level.ToString(), r.Message });
}

public interface ILogAppender { void Append(string line); }
public sealed class ConsoleLogAppender : ILogAppender
{
    public void Append(string line) => Console.WriteLine(line);
}

public sealed class AsyncLogAppender : ILogAppender, IAsyncDisposable
{
    private readonly Channel<string> _channel;
    private readonly Task _drainTask;
    public long DroppedCount { get; private set; }

    public AsyncLogAppender(ILogAppender inner, int capacity = 10_000)
    {
        _channel = Channel.CreateBounded<string>(new BoundedChannelOptions(capacity)
        {
            FullMode = BoundedChannelFullMode.DropWrite
        });
        _drainTask = Task.Run(async () =>
        {
            await foreach (var line in _channel.Reader.ReadAllAsync())
                inner.Append(line);
        });
    }

    public void Append(string line)
    {
        if (!_channel.Writer.TryWrite(line)) DroppedCount++;
    }

    public async ValueTask DisposeAsync()
    {
        _channel.Writer.Complete();
        await _drainTask;
    }
}

public sealed class AppLogger
{
    private readonly LogLevel _minLevel;
    private readonly ILogFormatter _formatter;
    private readonly IReadOnlyList<ILogAppender> _appenders;
    private readonly object _lock = new();

    public AppLogger(LogLevel minLevel, ILogFormatter formatter, IReadOnlyList<ILogAppender> appenders) =>
        (_minLevel, _formatter, _appenders) = (minLevel, formatter, appenders);

    public void Log(LogLevel level, Func<string> messageFactory)
    {
        if (level < _minLevel) return;
        var line = _formatter.Format(new LogRecord(level, messageFactory(), DateTimeOffset.UtcNow));
        lock (_lock) { foreach (var a in _appenders) a.Append(line); }
    }
}
```

---

## 4. Production Anti-Patterns

| Anti-Pattern | Symptom | Why It Hurts | Production Fix |
| :--- | :--- | :--- | :--- |
| **Blocking I/O inside caller mutex** | Request p99 spikes whenever disk/network slows | All application threads stall waiting for the logger lock | Use a bounded `AsyncAppender` (`queue.Queue` / `Channel`) |
| **Unbounded log queue** | Process crashes with OOM during sink outage | Failed sink causes millions of log strings to accumulate in RAM | Bound the queue (`maxsize`) and drop or sample on overflow |
| **Eager `DEBUG` string formatting** | High CPU & GC pressure in production | `json.dumps()` / string interpolation runs even when `DEBUG` is off | Guard with `is_enabled(level)` or pass a lazy `Callable` / `Func<string>` |
| **Logging raw PII / secrets** | Credit cards or JWTs appear in Kibana/Datadog | Compliance breach (PCI/GDPR) and credential leakage | Add a redacting `Formatter` or `SensitiveDataFilter` before serialization |

---

## 5. Interview Exercises & Q&A

<details>
<summary><b>Exercise 1 (Easy): Why Separate `Formatter` from `Appender`?</b></summary>

**Question:** Why not let `FileAppender` format its own JSON and `ConsoleAppender` format its own text?

**Answer:** That couples formatting to destination (N formatters × M appenders = N×M classes). Separating `Formatter` (Strategy) from `Appender` (Observer/Sink) lets you send JSON to Console in Kubernetes and PlainText to a local file in dev without duplicating formatting logic.
</details>

<details>
<summary><b>Exercise 2 (Medium): How Do You Make Logging Non-Blocking Under High QPS?</b></summary>

**Question:** Your service handles 20,000 RPS and cannot afford disk `fsync()` latency on request threads. How do you design the appender?

**Answer:** Wrap the sink in an `AsyncAppender` backed by a bounded ring buffer (`queue.Queue(maxsize=...)` in Python or `Channel.CreateBounded` in C#) drained by a dedicated background worker. Use `put_nowait` / `TryWrite` with a drop-newest or drop-oldest policy so request threads never block, and flush in batches (e.g., every 100ms or 256 records) for throughput.
</details>

<details>
<summary><b>Exercise 3 (Hard): Preventing `logger.debug(expensive_fn())` CPU Waste</b></summary>

**Question:** Even with `min_level = INFO`, `logger.debug(serialize_state())` still slows down your hot path. Why, and how do you fix it?

**Answer:** Python and C# evaluate method arguments **eagerly** before `logger.debug()` is entered. Fix it by accepting a lazy lambda (`logger.log(LogLevel.DEBUG, lambda: serialize_state())` / `Func<string>`), or checking `if logger.is_enabled(LogLevel.DEBUG):` before building the string.
</details>


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Logging: A Level Filter With Per-Logger Overrides](/practice/code/log-level-filter/):** the most specific dotted name wins.
- **[Logging: Build the Message Only If the Line Is Kept](/practice/code/log-lazy-message-gate/):** gate first, then build the text.
- **[Logging: A Bounded Buffer That Counts What It Drops](/practice/code/log-bounded-buffer/):** a drop policy and a dropped counter.

More practice on the same ideas:

- **[Logger Framework](/practice/code/lld-logger-framework/):** build levels, formatters and appenders.
- **[Retry and Logging Decorators](/practice/code/retry-logging-decorators/):** logging around calls.
- **[Publish-Subscribe Event Bus](/practice/code/observer-event-bus/):** fan out to several sinks.
- **[Notification Channel Factory](/practice/code/lld-notification-factory/):** pick an implementation by key.

For more practice, take the full quiz set [Logging framework: level gate, lazy messages and a bounded queue](/practice/quiz/lld-logging-framework-lazy-queue/) (16 questions).

---

## What you'd say in two minutes

> "I split a logger into three jobs: a level gate that drops early, a formatter strategy that turns a record into text, and appenders that deliver it. Expensive messages are passed as functions so they are built only if the line is kept. Between the caller and a slow sink I put a bounded queue that drops and counts when it is full, so logging can never stall a request."

## One-page cheat sheet

```text
LOGGER   gate (level) -> format (strategy) -> deliver (appenders)
Gate     compare level BEFORE building anything
Lazy     pass a function for costly messages; call it only when kept
Queue    bounded; when full drop and count, never block the caller
Sinks    console, file, json: new sink = new class, no app change
Visible  keep a dropped counter, never lose lines silently
```

## Check yourself

> [!cheatsheet] Logging Framework — Master Cheat Sheet
> ### 1. Pipeline & Non-Blocking Design
> - **Gate First:** Check `level >= min_level` before building or formatting any message; pass `Callable[[], str]` / `Func<string>` for expensive payloads so disabled `DEBUG` logs allocate nothing.
> - **Separate Concerns:** `Formatter` (Strategy: text, JSON, redacting) converts a `LogRecord` to a string; `Appender` (Observer/Sink: console, file, OTel) writes it.
> - **Bounded Async Queue:** Wrap slow I/O sinks in `AsyncAppender` (`queue.Queue(maxsize=...)` / `Channel.CreateBounded`). Use non-blocking enqueue (`put_nowait` / `TryWrite`) and increment `dropped_count` on overflow.
>
> ### 2. Design & Interview Checklist
> - [ ] Never hold a global logger lock across disk `fsync()` or network I/O
> - [ ] Bound the async queue to prevent OOM during sink outages
> - [ ] Expose `dropped_count` as a metric so backpressure loss is observable
> - [ ] Drain and flush remaining queued logs gracefully on `close()` / `DisposeAsync()`

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Logging Framework Quiz](/practice/quiz/lld-sys-36-01-logging-framework/).

<details>
<summary><strong>1. Why must the level check happen before formatting or evaluating the message?</strong></summary>

When <code>DEBUG</code> is disabled in production, checking the level first avoids allocating <code>LogRecord</code> objects and serializing large payloads (such as <code>json.dumps(cart)</code>) that will be discarded anyway.
</details>

<details>
<summary><strong>2. Why does <code>logger.debug(json.dumps(cart))</code> still burn CPU even when <code>min_level</code> is <code>INFO</code>?</strong></summary>

Both Python and C# evaluate method arguments <strong>eagerly</strong> before entering <code>logger.debug()</code>. Passing a lazy lambda (<code>lambda: json.dumps(cart)</code> / <code>Func&lt;string&gt;</code>) or guarding with <code>is_enabled()</code> defers evaluation until the gate passes.
</details>

<details>
<summary><strong>3. What happens if a synchronous <code>FileAppender</code> holds a global lock during disk <code>fsync()</code>?</strong></summary>

Every request thread calling <code>logger.info()</code> piles up on that single mutex, turning a 350ms disk stall into a service-wide latency spike and health-check timeout.
</details>

<details>
<summary><strong>4. Why should an <code>AsyncAppender</code> use a bounded queue rather than an unbounded queue?</strong></summary>

If the downstream sink goes down or slows to a crawl, an unbounded queue accumulates millions of log strings in RAM until the process crashes with Out-Of-Memory (OOM).
</details>

<details>
<summary><strong>5. What should <code>AsyncAppender</code> do when its bounded queue is full?</strong></summary>

Drop the log line (or apply a drop-oldest/drop-newest policy), return immediately so the caller thread never blocks, and increment a visible <code>dropped_count</code> counter/metric.
</details>

<details>
<summary><strong>6. Why separate <code>Formatter</code> from <code>Appender</code> instead of putting JSON formatting inside <code>FileAppender</code>?</strong></summary>

Combining them creates an $N \times M$ class explosion. Keeping <code>Formatter</code> as a Strategy and <code>Appender</code> as a Sink lets any formatter pair with any destination without duplicating code.
</details>

---

## Summary

- **Three-stage pipeline:** Gate by `LogLevel` first, format via a `Formatter` strategy second, and deliver to `Appender` sinks last.
- **Lazy evaluation:** Accept `Callable` / `Func<string>` or check `is_enabled()` so suppressed debug logs incur near-zero CPU and allocation cost.
- **Backpressure over blocking:** An `AsyncAppender` with a bounded queue (`queue.Queue` / `Channel.CreateBounded`) decouples request threads from slow disk or network sinks.
- **Observable loss:** Track `dropped_count` when the queue overflows and flush cleanly on shutdown, never letting logging stall or OOM the application.

> [!check]
> - I can separate level filtering, formatting and delivery
> - I can avoid building a message that will be dropped
> - I can put a bounded queue between the caller and a slow sink
> - I can count dropped lines so loss is visible
> - I can add a new sink without touching application code

## Go deeper on the site

- [36.2 · Notification Service (Multi-Channel, Retries & Templates)](../02-notification-service/README.md): the next lecture
- [Quiz: logging framework](/practice/quiz/lld-logging-framework-lazy-queue/)
- [Track 36 overview](../README.md)

## Further reading

- [Python documentation: Logging HOWTO](https://docs.python.org/3/howto/logging.html)
- [Python documentation: logging, Logging facility for Python](https://docs.python.org/3/library/logging.html)

## Next

**[36.2 · Notification Service (Multi-Channel, Retries & Templates)](../02-notification-service/README.md)**: retries, idempotency keys and channels for a notification service.
