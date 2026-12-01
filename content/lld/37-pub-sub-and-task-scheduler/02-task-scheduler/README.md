> **Track:** [37 · In-Memory Pub-Sub & Task Scheduler](../README.md) · **Part 2 of 2**

# 37.2 · Delayed & Recurring Task Scheduler

> **Prerequisites:** [37.1 · In-Memory Pub-Sub](../01-in-memory-pub-sub/README.md)  
> **Reading time:** ~25 minutes

> [!NOTE]
> **In one line:** Store pending jobs in a **Min-Heap (`PriorityQueue`) ordered by `next_run_at`**, wake the dispatcher thread with a **`Condition` variable**, and dispatch due jobs to a **Worker Pool**.

```mermaid
flowchart LR
    API["schedule(task, delay)"] --> HEAP["Min-Heap (next_run_at)"]
    HEAP -->|"Condition.wait(timeout)"| DISP["Dispatcher Thread"]
    DISP -->|"Due now"| POOL["Worker ThreadPool"]
    POOL -->|"If recurring"| HEAP
```

## Python Implementation

```python
from __future__ import annotations
from dataclasses import dataclass, field
import heapq
import threading
import time
from typing import Callable


@dataclass(order=True)
class ScheduledJob:
    run_at: float
    interval_sec: float | None = field(compare=False, default=None)
    fn: Callable[[], None] = field(compare=False, default=lambda: None)


class TaskScheduler:
    def __init__(self) -> None:
        self._heap: list[ScheduledJob] = []
        self._cv = threading.Condition()
        self._stopped = False
        self._dispatcher = threading.Thread(target=self._run, daemon=True)
        self._dispatcher.start()

    def schedule(self, delay_sec: float, fn: Callable[[], None], interval_sec: float | None = None) -> None:
        with self._cv:
            heapq.heappush(self._heap, ScheduledJob(time.monotonic() + delay_sec, interval_sec, fn))
            self._cv.notify()

    def _run(self) -> None:
        while True:
            with self._cv:
                while not self._heap and not self._stopped:
                    self._cv.wait()
                if self._stopped:
                    return
                now = time.monotonic()
                job = self._heap[0]
                if job.run_at > now:
                    self._cv.wait(timeout=job.run_at - now)
                    continue
                heapq.heappop(self._heap)
            threading.Thread(target=job.fn, daemon=True).start()
            if job.interval_sec is not None:
                self.schedule(job.interval_sec, job.fn, job.interval_sec)

    def stop(self) -> None:
        with self._cv:
            self._stopped = True
            self._cv.notify_all()
```

## C# Implementation

```csharp
using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;

public sealed record JobItem(DateTimeOffset RunAt, TimeSpan? Interval, Action Work);

public sealed class SimpleTaskScheduler
{
    private readonly PriorityQueue<JobItem, DateTimeOffset> _pq = new();
    private readonly object _lock = new();

    public void Schedule(TimeSpan delay, Action work, TimeSpan? interval = null)
    {
        var runAt = DateTimeOffset.UtcNow + delay;
        lock (_lock)
        {
            _pq.Enqueue(new JobItem(runAt, interval, work), runAt);
            Monitor.Pulse(_lock);
        }
    }

    public void Start(CancellationToken ct) => Task.Run(() =>
    {
        while (!ct.IsCancellationRequested)
        {
            JobItem? due = null;
            lock (_lock)
            {
                while (_pq.Count == 0 && !ct.IsCancellationRequested) Monitor.Wait(_lock);
                if (ct.IsCancellationRequested) break;
                _pq.TryPeek(out var top, out _);
                var wait = top!.RunAt - DateTimeOffset.UtcNow;
                if (wait > TimeSpan.Zero) { Monitor.Wait(_lock, wait); continue; }
                due = _pq.Dequeue();
            }
            Task.Run(due.Work, ct);
            if (due.Interval is { } iv) Schedule(iv, due.Work, iv);
        }
    }, ct);
}
```

## Interview Follow-Ups
1. **Why use `Condition.wait(timeout)` instead of `time.sleep(0.1)` polling?**
   <details><summary>Show Answer</summary>Polling wastes CPU when idle and adds up to 100ms jitter; `Condition.wait(timeout)` sleeps with zero CPU until either the next job is due or an earlier job is inserted (`notify()`).</details>
2. **Fixed-rate vs. fixed-delay recurring jobs?**
   <details><summary>Show Answer</summary>Fixed-rate schedules `prev_run_at + interval` (catches up); fixed-delay schedules `completion_time + interval` (prevents overlapping runs of slow jobs).</details>

---

**Back to track:** [37 · In-Memory Pub-Sub & Task Scheduler](../README.md)
