> **Track:** [36 · Logging Framework & Notification Service](../README.md) · **Part 1 of 2**

# 36.1 · Logging Framework (Levels, Appenders & Formatters)

> **Prerequisites:** [06 · Creational](../06-creational-patterns/README.md), [08 · Behavioral I (Strategy)](../08-behavioral-patterns-i/README.md), [09 · Behavioral II (Chain of Responsibility)](../09-behavioral-patterns-ii/README.md)  
> **Reading time:** ~25 minutes

> [!NOTE]
> **In one line:** Separate **LogLevel filtering**, **Formatting (`Strategy`)**, and **Destinations (`Appender` / `Observer`)** so adding a JSON file sink or Kafka sink never touches application code.

```mermaid
flowchart LR
    CALL["logger.info(msg)"] --> LVL{"level >= minLevel?"}
    LVL -->|No| DROP["Drop"]
    LVL -->|Yes| FMT["Formatter (Text / JSON)"]
    FMT --> APP1["ConsoleAppender"]
    FMT --> APP2["FileAppender"]
```

## Python Implementation

```python
from __future__ import annotations
from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime, timezone
from enum import IntEnum
import json
import threading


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


class Logger:
    def __init__(self, min_level: LogLevel, formatter: Formatter, appenders: list[Appender]) -> None:
        self.min_level = min_level
        self.formatter = formatter
        self.appenders = appenders
        self._lock = threading.Lock()

    def log(self, level: LogLevel, message: str) -> None:
        if level < self.min_level:
            return
        rec = LogRecord(level, message, datetime.now(timezone.utc).isoformat())
        line = self.formatter.format(rec)
        with self._lock:
            for app in self.appenders:
                app.append(line)


if __name__ == "__main__":
    log = Logger(LogLevel.INFO, JsonFormatter(), [ConsoleAppender()])
    log.log(LogLevel.DEBUG, "ignored")
    log.log(LogLevel.INFO, "server started")
```

## C# Implementation

```csharp
using System;
using System.Collections.Generic;
using System.Text.Json;

public enum LogLevel { Debug = 10, Info = 20, Warn = 30, Error = 40 }
public sealed record LogRecord(LogLevel Level, string Message, DateTimeOffset Timestamp);

public interface ILogFormatter { string Format(LogRecord record); }
public sealed class JsonLogFormatter : ILogFormatter
{
    public string Format(LogRecord r) => JsonSerializer.Serialize(new { r.Timestamp, Level = r.Level.ToString(), r.Message });
}

public interface ILogAppender { void Append(string line); }
public sealed class ConsoleLogAppender : ILogAppender
{
    public void Append(string line) => Console.WriteLine(line);
}

public sealed class AppLogger
{
    private readonly LogLevel _minLevel;
    private readonly ILogFormatter _formatter;
    private readonly IReadOnlyList<ILogAppender> _appenders;
    private readonly object _lock = new();

    public AppLogger(LogLevel minLevel, ILogFormatter formatter, IReadOnlyList<ILogAppender> appenders) =>
        (_minLevel, _formatter, _appenders) = (minLevel, formatter, appenders);

    public void Log(LogLevel level, string message)
    {
        if (level < _minLevel) return;
        var line = _formatter.Format(new LogRecord(level, message, DateTimeOffset.UtcNow));
        lock (_lock) { foreach (var a in _appenders) a.Append(line); }
    }
}
```

## Interview Follow-Ups
1. **How do you make logging non-blocking under high QPS?**
   <details><summary>Show Answer</summary>Use an `AsyncAppender` wrapping a bounded ring buffer / `BlockingCollection` (`queue.Queue` in Python) drained by a background worker thread, with a drop-oldest or fallback policy when full.</details>
2. **How do you prevent `logger.debug(expensive_fn())` from computing when `DEBUG` is disabled?**
   <details><summary>Show Answer</summary>Accept a lazy lambda/callable `Func<string>` or check `is_enabled(LogLevel.DEBUG)` before formatting arguments.</details>

---

**Next:** [36.2 · Notification Service](../02-notification-service/README.md)
