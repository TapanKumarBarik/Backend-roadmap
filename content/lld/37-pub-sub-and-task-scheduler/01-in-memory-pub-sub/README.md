> **Track:** [37 · In-Memory Pub-Sub & Task Scheduler](../README.md) · **Part 1 of 2**

# 37.1 · In-Memory Pub-Sub Broker (Topics, Subscribers & Offsets)

> **Prerequisites:** [10 · Concurrency-Safe Design](../10-concurrency-safe-design/README.md)  
> **Reading time:** ~25 minutes

> [!NOTE]
> **In one line:** Decouple **Publishers** from **Subscribers** using `Topic` queues and per-subscriber worker loops so a slow consumer never blocks `publish()`.

```mermaid
flowchart LR
    PUB["Publisher"] -->|"publish(topic, msg)"| BRK["MessageBroker"]
    BRK --> T1["Topic: orders"]
    T1 --> S1["Subscriber A (Queue + Thread)"]
    T1 --> S2["Subscriber B (Queue + Thread)"]
```

## Python Implementation

```python
from __future__ import annotations
from dataclasses import dataclass
import queue
import threading
from typing import Callable


@dataclass(frozen=True)
class Message:
    topic: str
    payload: str


class Subscriber:
    def __init__(self, name: str, handler: Callable[[Message], None]) -> None:
        self.name = name
        self._handler = handler
        self._q: queue.Queue[Message | None] = queue.Queue()
        self._thread = threading.Thread(target=self._loop, daemon=True)
        self._thread.start()

    def enqueue(self, msg: Message) -> None:
        self._q.put(msg)

    def _loop(self) -> None:
        while (msg := self._q.get()) is not None:
            self._handler(msg)


class PubSubBroker:
    def __init__(self) -> None:
        self._topics: dict[str, list[Subscriber]] = {}
        self._lock = threading.Lock()

    def subscribe(self, topic: str, sub: Subscriber) -> None:
        with self._lock:
            self._topics.setdefault(topic, []).append(sub)

    def publish(self, topic: str, payload: str) -> None:
        with self._lock:
            subs = list(self._topics.get(topic, []))
        msg = Message(topic, payload)
        for s in subs:
            s.enqueue(msg)
```

## C# Implementation

```csharp
using System;
using System.Collections.Concurrent;
using System.Threading.Channels;
using System.Threading.Tasks;

public sealed record BrokerMessage(string Topic, string Payload);

public sealed class BrokerSubscriber
{
    private readonly Channel<BrokerMessage> _ch = Channel.CreateUnbounded<BrokerMessage>();
    public BrokerSubscriber(Func<BrokerMessage, Task> handler)
    {
        _ = Task.Run(async () =>
        {
            await foreach (var msg in _ch.Reader.ReadAllAsync())
                await handler(msg);
        });
    }
    public void Enqueue(BrokerMessage msg) => _ch.Writer.TryWrite(msg);
}

public sealed class InMemoryBroker
{
    private readonly ConcurrentDictionary<string, ConcurrentBag<BrokerSubscriber>> _topics = new();
    public void Subscribe(string topic, BrokerSubscriber sub) =>
        _topics.GetOrAdd(topic, _ => new()).Add(sub);

    public void Publish(string topic, string payload)
    {
        if (_topics.TryGetValue(topic, out var subs))
            foreach (var s in subs) s.Enqueue(new BrokerMessage(topic, payload));
    }
}
```

## Interview Follow-Ups
1. **How do you add Consumer Groups (so 1 message goes to only 1 worker in a group)?**
   <details><summary>Show Answer</summary>Give each Consumer Group one shared `Queue` / `Channel` per topic partition, and let multiple worker threads pull from that shared group queue.</details>
2. **How do you support message replay from an offset?**
   <details><summary>Show Answer</summary>Store messages in an append-only `list` / ring buffer per topic and track an integer `offset` cursor per subscriber instead of deleting on delivery.</details>

---

**Next:** [37.2 · Task Scheduler](../02-task-scheduler/README.md)
