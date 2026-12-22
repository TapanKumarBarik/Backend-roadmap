> **Track:** [37 · In-Memory Pub-Sub & Task Scheduler](../README.md) · **Part 1 of 2**

# 37.1 · In-Memory Pub-Sub Broker (Topics, Subscribers & Offsets)

> **Prerequisites:** [10 · Concurrency-Safe Design](../../10-concurrency-safe-design/README.md)  
> **Reading time:** ~25 minutes

> [!TIP]
> **The Golden Rule:** Decouple **Publishers** from **Subscribers** using **per-subscriber bounded queues** and isolated worker loops so a slow or crashing consumer never blocks `publish()` or starves healthy subscribers. Snapshot subscriber lists under a short lock, deliver *outside* the lock, and track integer **offsets** against an append-only topic log if replay is required.

> [!sixty]
> 1. A bus maps a **topic** to a list of subscribers; `publish` calls each one.
> 2. Loop over a **copy** of the list, because handlers may subscribe or unsubscribe while it runs.
> 3. Catch errors per subscriber, record them and keep going.
> 4. Publishing to a topic with no subscribers is not an error.
> 5. For slow handlers, give each subscriber its own queue so one cannot hold up the rest.

---

## A puzzle: a subscriber that raised

Three subscribers listen to `order.created`: an audit one, a broken one and a mail one. One message is published, then one to a topic nobody listens to. What happens?

```python
from collections import defaultdict


class Bus:
    def __init__(self):
        self.subs = defaultdict(list)
        self.errors = []

    def subscribe(self, topic, fn):
        self.subs[topic].append(fn)

    def publish(self, topic, msg):
        delivered = 0
        for fn in list(self.subs[topic]):                # copy: handlers may unsubscribe or subscribe
            try:
                fn(msg)
                delivered += 1
            except Exception as e:
                self.errors.append(f"{fn.__name__}: {e}")  # isolate the failing subscriber
        return delivered


got = []


def audit(m):
    got.append(("audit", m))


def broken(m):
    raise RuntimeError("boom")


def mail(m):
    got.append(("mail", m))


bus = Bus()
for f in (audit, broken, mail):
    bus.subscribe("order.created", f)
print(bus.publish("order.created", "o1"))
print(got)
print(bus.errors)
print(bus.publish("order.cancelled", "o1"))              # nobody listens: not an error
```

<details>
<summary>Answer</summary>

```text
2
[('audit', 'o1'), ('mail', 'o1')]
['broken: boom']
0
```

The audit and mail subscribers both receive the message, so `publish` reports `2` delivered. The broken one raised `boom`, which the bus caught and recorded as `broken: boom` instead of letting it stop the loop. Publishing `order.cancelled` with no subscribers returns `0` and does not fail.

</details>

---

---

## 1. Visual Mental Model: Topic Fan-Out & Consumer Isolation

**Step 1: Publish & Topic Log**

```mermaid
flowchart TD
    PUB["Publisher"] -->|"publish(topic, payload)"| BRK["PubSubBroker\n(Snapshot Subscribers)"]
    BRK --> T1["Topic: orders\n(Append-Only Log + Offsets)"]

    classDef fast fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef mid fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;

    class PUB fast;
    class BRK,T1 mid;
```

**Step 2: Isolated Per-Subscriber Queues**

```mermaid
flowchart TD
    T1["Topic: orders"] --> Q1["Bounded Queue A\n(maxsize=1000)"]
    T1 --> Q2["Bounded Queue B\n(maxsize=1000)"]
    Q1 --> W1["Worker Thread A\n(Fast: 1ms)"]
    Q2 --> W2["Worker Thread B\n(Slow: 500ms)"]

    classDef fast fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef mid fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef warn fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;

    class W1 fast;
    class T1,Q1,Q2 mid;
    class W2 warn;
```

---

## 2. Production War Story: The Slow-Subscriber Head-of-Line Outage

### The Incident
An order-processing service used an in-memory event bus to fan out `OrderPlaced` events to three subscribers: `InventoryReserver`, `ReceiptEmailer`, and `AnalyticsWarehouseSync`:
1. Initially, `publish()` iterated through subscribers and called `sub.handler(msg)` **synchronously** under `self._lock`.
2. When the analytics warehouse had a 2-second GC pause, `AnalyticsWarehouseSync` stalled `publish()`, blocking `InventoryReserver` and timing out customer checkouts.
3. Engineers moved to async per-subscriber threads—but used an **unbounded** `queue.Queue()`. When analytics went down for 40 minutes, 2.4 million `OrderPlaced` events piled up in RAM and crashed the entire API pod with `OutOfMemoryError`.

**Step 1: Fast Subscriber Path**

```mermaid
sequenceDiagram
    autonumber
    participant Pub as OrderService
    participant Brk as PubSubBroker
    participant Fast as InventorySub (Fast)

    Pub->>Brk: publish("orders", "order-101")
    Brk->>Fast: enqueue(msg) -> Non-blocking OK!
    Fast-->>Pub: Inventory reserved in 2ms
```

**Step 2: Slow Subscriber Isolation**

```mermaid
sequenceDiagram
    autonumber
    participant Brk as PubSubBroker
    participant Slow as AnalyticsSub (Slow)

    Brk->>Slow: enqueue(msg) -> Queue Full!
    Note over Brk,Slow: Bounded queue triggers Drop-Oldest / DLQ + Alert<br/>Publisher & Fast Subscriber stay 100% unaffected!
```

### The Verified Fix
1. **Snapshot Under Lock, Enqueue Outside Lock:** `publish()` copies the subscriber list under `_lock` and releases it immediately before touching any queue.
2. **Bounded Per-Subscriber Queues + Exception Isolation:** Cap each subscriber's queue (`maxsize`) with an explicit overflow counter/DLQ, and wrap `_handler(msg)` in `try/except` so one bad payload never kills the worker thread.

---

## 3. Production Implementation (Python & C#)

### Python: Bounded Async `PubSubBroker` with Exception Isolation & Shutdown

```python
from __future__ import annotations
from dataclasses import dataclass
import queue
import threading
from typing import Callable


@dataclass(frozen=True)
class Message:
    topic: str
    offset: int
    payload: str


class Subscriber:
    def __init__(
        self,
        name: str,
        handler: Callable[[Message], None],
        max_queue_size: int = 1024,
    ) -> None:
        self.name = name
        self._handler = handler
        self._q: queue.Queue[Message | None] = queue.Queue(maxsize=max_queue_size)
        self.dropped = 0
        self.errors = 0
        self._thread = threading.Thread(target=self._loop, name=f"sub-{name}", daemon=True)
        self._thread.start()

    def enqueue(self, msg: Message) -> None:
        try:
            self._q.put_nowait(msg)
        except queue.Full:
            self.dropped += 1

    def _loop(self) -> None:
        while (msg := self._q.get()) is not None:
            try:
                self._handler(msg)
            except Exception:
                self.errors += 1
            finally:
                self._q.task_done()

    def close(self) -> None:
        self._q.put(None)
        self._thread.join(timeout=2.0)


class PubSubBroker:
    def __init__(self) -> None:
        self._topics: dict[str, list[Subscriber]] = {}
        self._offsets: dict[str, int] = {}
        self._lock = threading.Lock()

    def subscribe(self, topic: str, sub: Subscriber) -> None:
        with self._lock:
            subs = self._topics.setdefault(topic, [])
            if sub not in subs:
                subs.append(sub)

    def unsubscribe(self, topic: str, sub: Subscriber) -> None:
        with self._lock:
            if topic in self._topics:
                self._topics[topic] = [s for s in self._topics[topic] if s is not sub]

    def publish(self, topic: str, payload: str) -> int:
        with self._lock:
            offset = self._offsets.get(topic, 0)
            self._offsets[topic] = offset + 1
            subs = list(self._topics.get(topic, []))
        msg = Message(topic, offset, payload)
        for s in subs:
            s.enqueue(msg)
        return offset


if __name__ == "__main__":
    broker = PubSubBroker()
    inv = Subscriber("inventory", lambda m: print(f"[INV #{m.offset}] {m.payload}"))
    ana = Subscriber("analytics", lambda m: print(f"[ANA #{m.offset}] {m.payload}"))
    broker.subscribe("orders", inv)
    broker.subscribe("orders", ana)
    broker.publish("orders", "order-101")
    inv.close()
    ana.close()
```

### C#: `Channel<T>` Bounded Subscribers & Thread-Safe `InMemoryBroker`

```csharp
using System;
using System.Collections.Concurrent;
using System.Threading;
using System.Threading.Channels;
using System.Threading.Tasks;

public sealed record BrokerMessage(string Topic, long Offset, string Payload);

public sealed class BrokerSubscriber : IAsyncDisposable
{
    private readonly Channel<BrokerMessage> _ch;
    private readonly Task _worker;
    public long DroppedCount { get; private set; }

    public BrokerSubscriber(Func<BrokerMessage, Task> handler, int capacity = 1024)
    {
        _ch = Channel.CreateBounded<BrokerMessage>(new BoundedChannelOptions(capacity)
        {
            FullMode = BoundedChannelFullMode.DropWrite
        });
        _worker = Task.Run(async () =>
        {
            await foreach (var msg in _ch.Reader.ReadAllAsync())
            {
                try { await handler(msg); }
                catch { /* isolate poison pill; emit metric / DLQ */ }
            }
        });
    }

    public void Enqueue(BrokerMessage msg)
    {
        if (!_ch.Writer.TryWrite(msg)) DroppedCount++;
    }

    public async ValueTask DisposeAsync()
    {
        _ch.Writer.Complete();
        await _worker;
    }
}

public sealed class InMemoryBroker
{
    private readonly ConcurrentDictionary<string, ConcurrentBag<BrokerSubscriber>> _topics = new();
    private readonly ConcurrentDictionary<string, long> _offsets = new();

    public void Subscribe(string topic, BrokerSubscriber sub) =>
        _topics.GetOrAdd(topic, _ => new()).Add(sub);

    public long Publish(string topic, string payload)
    {
        var offset = _offsets.AddOrUpdate(topic, 0, (_, prev) => prev + 1);
        if (_topics.TryGetValue(topic, out var subs))
        {
            var msg = new BrokerMessage(topic, offset, payload);
            foreach (var s in subs) s.Enqueue(msg);
        }
        return offset;
    }
}
```

---

## 4. Production Anti-Patterns

| Anti-Pattern | Symptom | Why It Hurts | Production Fix |
| :--- | :--- | :--- | :--- |
| **Synchronous handler inside `publish()`** | One slow subscriber stalls all publishers & peers | Head-of-line blocking destroys p99 latency | Give each subscriber a dedicated queue + worker loop |
| **Unbounded subscriber queues** | Process OOMs when a consumer falls behind | Backlog grows without limit in RAM | Use bounded queues (`maxsize` / `CreateBounded`) with drop/DLQ |
| **Holding broker lock during delivery** | Deadlocks when a handler calls `subscribe()` or `publish()` | Re-entrant lock contention or deadlock | Snapshot subscriber list under lock, then release before `enqueue()` |
| **Uncaught exceptions in worker loop** | Subscriber silently stops consuming forever | First "poison pill" message kills the background thread | Wrap `_handler(msg)` in `try/except`, log, and route to DLQ |

---

## 5. Interview Exercises & Q&A

<details>
<summary><b>Exercise 1 (Easy): Supporting Consumer Groups (Competing Consumers)</b></summary>

**Question:** Right now, every subscriber to `"orders"` receives every message (fan-out). How do you add Consumer Groups so 1 message goes to only 1 worker inside a group?

**Answer:** Give each `(topic, group_id)` pair **one shared `Queue` / `Channel`** instead of one queue per worker. Multiple worker threads inside that group pull from the same shared group queue, giving load-balanced competing consumption while still fanning out across different groups.
</details>

<details>
<summary><b>Exercise 2 (Medium): Supporting Message Replay from an Offset</b></summary>

**Question:** A subscriber crashes and restarts. How do you let it replay missed messages starting from `offset = 42`?

**Answer:** Replace ephemeral deletion with an **append-only log** (`list[Message]` or bounded ring buffer) per topic, and store an integer `offset` cursor per `(topic, subscriber)`. On reconnect or `seek(offset)`, the broker serves messages from `log[offset:]` instead of only newly published events.
</details>

<details>
<summary><b>Exercise 3 (Hard): Avoiding Memory Leaks on Short-Lived Subscribers</b></summary>

**Question:** WebSocket clients subscribe to `"ticker:AAPL"` and disconnect 30 seconds later without calling `unsubscribe()`. How do you prevent leaking `Subscriber` objects and threads?

**Answer:** Implement explicit lifecycle cleanup (`unsubscribe()` + `close()` on disconnect), track last-heartbeat or queue-full streaks to auto-evict dead subscribers, and consider an `asyncio` / `Channel` multiplexed dispatcher instead of spawning one OS thread per transient client.
</details>


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Publish-Subscribe Broker](/practice/code/lld-pubsub-broker/):** topics, subscribe and publish.
- **[Publish-Subscribe Event Bus](/practice/code/observer-event-bus/):** the Observer pattern.
- **[Event Bus](/practice/code/event-bus/):** a small bus with handlers.
- **[Notification Dispatcher](/practice/code/notification-dispatcher/):** fan out one message.

For more practice, take the full quiz set [In-memory pub/sub: topics and subscriber isolation](/practice/quiz/lld-pubsub-isolation/) (16 questions).

---

**Next:** [37.2 · Task Scheduler](../02-task-scheduler/README.md)
