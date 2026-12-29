> **Track:** [37 · In-Memory Pub-Sub & Task Scheduler](../README.md) · **Part 2 of 2**

# 37.2 · Delayed & Recurring Task Scheduler

<!-- hero: lld -->
**Low-Level Design · Lecture 37.2 · 25 minutes** · Prerequisites: [37.1 · In-Memory Pub-Sub](../01-in-memory-pub-sub/README.md).

> [!sixty]
> 1. Keep tasks in a **min-heap** keyed by run time; the next task is always the first.
> 2. Add an **increasing counter** to the key so two tasks at the same time run first come, first served.
> 3. Without the counter, equal times make Python compare the payloads, which can raise `TypeError`.
> 4. A task scheduled in the past runs on the next pass.
> 5. Use a monotonic clock, not wall time, so a clock jump does not fire everything.

> [!TIP]
> **Study pack** · [Case 37.02 · Equal deadlines in a scheduler · PDF](/notes/lld-study-pack/lld-machine-coding-extensions.pdf)

## Roadmap

A scheduler runs a job later, or again and again. The core is small, a **min-heap keyed by run time**, but the interview follow-ups are not: two jobs at the same time, a job in the past, cancelling one, and a clock that jumps. This lecture builds the heap and the dispatcher.

After this lecture you will be able to:

- keep pending tasks in a min-heap keyed by run time
- break ties with a counter so equal times run in order
- cancel a task without scanning the heap
- use a monotonic clock so a time jump does not fire everything
- run due tasks on a bounded worker pool

> [!key] **A min-heap on `(run_at, counter)` gives the next task in order.** The counter breaks ties and the clock must be monotonic.

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** Read the puzzle at the top and predict its output before you open the answer.


## A puzzle: two tasks at the same time

A scheduler gets `report` and `backup` both at time 5, `email` at 2 and `cleanup` at 9. It runs everything due by 5, then adds a task at time 1 and runs by 6. What happens? What would break without the counter?

```python
import heapq
import itertools


class Scheduler:
    def __init__(self):
        self.heap = []
        self.counter = itertools.count()
        self.now = 0

    def at(self, time, name):
        heapq.heappush(self.heap, (time, next(self.counter), name))   # counter breaks ties: FIFO

    def run_until(self, t):
        done = []
        while self.heap and self.heap[0][0] <= t:
            time, _, name = heapq.heappop(self.heap)
            self.now = time
            done.append((time, name))
        self.now = max(self.now, t)
        return done


s = Scheduler()
s.at(5, "report")
s.at(2, "email")
s.at(5, "backup")
s.at(9, "cleanup")
print(s.run_until(5))
print(s.now, len(s.heap))
s.at(1, "late")                                          # scheduled in the past: runs next
print(s.run_until(6))

try:
    heapq.heappush([], (1, {"a": 1}))
    h = [(1, {"a": 1})]
    heapq.heappush(h, (1, {"b": 2}))
except TypeError:
    print("without a counter, equal times cannot be compared")
```

<details>
<summary>Answer</summary>

```text
[(2, 'email'), (5, 'report'), (5, 'backup')]
5 1
[(1, 'late')]
without a counter, equal times cannot be compared
```

Running up to 5 gives `email` at 2, then `report` and `backup` at 5 in the order they were added (`[(2, 'email'), (5, 'report'), (5, 'backup')]`). The clock reads `5` and `1` task (`cleanup`) is left. A task added for time 1 is already late, so it runs on the next pass (`[(1, 'late')]`) and `cleanup` still waits. Without the counter two equal times make the heap compare the payload dicts, and Python cannot, so it raises `TypeError`.

</details>

---

---

## 1. Visual Mental Model: Min-Heap + Condition Variable + Worker Pool

```mermaid
flowchart TD
    API["schedule(delay, fn)"] -->|"heappush + cv.notify()"| HEAP["Min-Heap\n(Ordered by monotonic run_at)"]
    HEAP -->|"cv.wait(timeout = top.run_at - now)"| DISP["Single Dispatcher Thread"]
    DISP -->|"Due Now (Non-blocking)"| POOL["Bounded ThreadPoolExecutor\n(Max N Workers)"]
    POOL -->|"Recurring? Re-schedule"| HEAP

    classDef fast fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef mid fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef warn fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;

    class API fast;
    class HEAP,DISP mid;
    class POOL warn;
```

---

## 2. Production War Story: The NTP Clock Jump & Thread-Spawn Crash

### The Incident
A background billing service ran an in-memory scheduler for subscription renewals and webhook retries:
1. The scheduler computed `run_at = time.time() + delay`. When an NTP sync stepped the host's wall clock backward by 45 minutes, every pending job's `run_at - time.time()` grew by 45 minutes—silently halting all webhook retries.
2. Worse, when 6,000 delayed retries came due in the same second, the dispatcher called `threading.Thread(target=job.fn).start()` for every single one. The OS hit `ulimit -u` (`RuntimeError: can't start new thread`), killing the dispatcher loop permanently.

**Step 1: Schedule & Early Wakeup**

```mermaid
sequenceDiagram
    autonumber
    participant Caller as API Thread
    participant Heap as Min-Heap + Cond
    participant Disp as Dispatcher Thread

    Note over Heap,Disp: Heap top is Job B (60s) -> Disp sleeps cv.wait(60s)
    Caller->>Heap: schedule(delay=2s, Job A)
    Heap->>Disp: cv.notify() wakes Dispatcher early!
    Disp->>Heap: Peek top -> Job A due in 2s -> cv.wait(2s)
```

**Step 2: Monotonic Dispatch to Worker Pool**

```mermaid
sequenceDiagram
    autonumber
    participant Heap as Min-Heap + Cond
    participant Disp as Dispatcher Thread
    participant Pool as Bounded Worker Pool

    Note over Disp: 2s elapses (monotonic clock)
    Disp->>Pool: submit(Job A) -> Pool runs Job A
    Disp->>Heap: Peek top -> Job B due in 58s -> cv.wait(58s)
```

### The Verified Fix
1. **Use `time.monotonic()`:** Monotonic clocks never jump backward on NTP adjustments or Daylight Saving Time changes.
2. **Use a Bounded `ThreadPoolExecutor`:** Cap concurrent execution (e.g., `max_workers=16`) so a burst of due jobs queues cleanly in memory instead of exhausting OS threads.
3. **Add a Monotonic Tie-Breaker (`seq`):** Include an incrementing sequence ID in the heap item so equal `run_at` timestamps never try to compare `Callable` objects (which raises `TypeError` in Python).

---

## 3. Production Implementation (Python & C#)

### Python: Monotonic Min-Heap Scheduler with `ThreadPoolExecutor` & Cancellation

```python
from __future__ import annotations
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
import heapq
import itertools
import threading
import time
from typing import Callable


@dataclass(order=True)
class ScheduledJob:
    run_at: float
    seq: int
    interval_sec: float | None = field(compare=False, default=None)
    fn: Callable[[], None] = field(compare=False, default=lambda: None)
    cancelled: bool = field(compare=False, default=False)


class TaskScheduler:
    def __init__(self, max_workers: int = 8) -> None:
        self._heap: list[ScheduledJob] = []
        self._seq = itertools.count()
        self._cv = threading.Condition()
        self._pool = ThreadPoolExecutor(max_workers=max_workers, thread_name_prefix="sched")
        self._stopped = False
        self._dispatcher = threading.Thread(target=self._run, name="sched-disp", daemon=True)
        self._dispatcher.start()

    def schedule(
        self,
        delay_sec: float,
        fn: Callable[[], None],
        interval_sec: float | None = None,
    ) -> ScheduledJob:
        job = ScheduledJob(
            run_at=time.monotonic() + delay_sec,
            seq=next(self._seq),
            interval_sec=interval_sec,
            fn=fn,
        )
        with self._cv:
            heapq.heappush(self._heap, job)
            self._cv.notify()
        return job

    def cancel(self, job: ScheduledJob) -> None:
        # O(1) lazy tombstone cancellation; skipped when popped
        job.cancelled = True

    def _run(self) -> None:
        while True:
            with self._cv:
                while not self._heap and not self._stopped:
                    self._cv.wait()
                if self._stopped:
                    return
                now = time.monotonic()
                job = self._heap[0]
                if job.cancelled:
                    heapq.heappop(self._heap)
                    continue
                if job.run_at > now:
                    self._cv.wait(timeout=job.run_at - now)
                    continue
                heapq.heappop(self._heap)

            self._pool.submit(self._execute_and_reschedule, job)

    def _execute_and_reschedule(self, job: ScheduledJob) -> None:
        if job.cancelled:
            return
        try:
            job.fn()
        finally:
            # Fixed-delay: schedules next run after completion to prevent overlap
            if job.interval_sec is not None and not job.cancelled and not self._stopped:
                self.schedule(job.interval_sec, job.fn, job.interval_sec)

    def stop(self) -> None:
        with self._cv:
            self._stopped = True
            self._cv.notify_all()
        self._dispatcher.join(timeout=2.0)
        self._pool.shutdown(wait=True)


if __name__ == "__main__":
    sched = TaskScheduler(max_workers=4)
    sched.schedule(0.05, lambda: print("one-shot fired"))
    recurring = sched.schedule(0.02, lambda: print("tick"), interval_sec=0.05)
    time.sleep(0.14)
    sched.cancel(recurring)
    sched.stop()
```

### C#: `PriorityQueue<T, long>` + `Monitor.Wait` + `SemaphoreSlim` Bounded Concurrency

```csharp
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;

public sealed class JobItem
{
    public long RunAtTicks { get; }
    public TimeSpan? Interval { get; }
    public Action Work { get; }
    public volatile bool Cancelled;

    public JobItem(long runAtTicks, TimeSpan? interval, Action work) =>
        (RunAtTicks, Interval, Work) = (runAtTicks, interval, work);
}

public sealed class SimpleTaskScheduler
{
    private readonly PriorityQueue<JobItem, long> _pq = new();
    private readonly object _lock = new();
    private readonly SemaphoreSlim _concurrency;

    public SimpleTaskScheduler(int maxWorkers = 8) => _concurrency = new SemaphoreSlim(maxWorkers);

    private static long NowTicks() => Stopwatch.GetTimestamp();

    public JobItem Schedule(TimeSpan delay, Action work, TimeSpan? interval = null)
    {
        var runAt = NowTicks() + (long)(delay.TotalSeconds * Stopwatch.Frequency);
        var item = new JobItem(runAt, interval, work);
        lock (_lock)
        {
            _pq.Enqueue(item, runAt);
            Monitor.Pulse(_lock);
        }
        return item;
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
                if (top!.Cancelled) { _pq.Dequeue(); continue; }
                var remainingMs = (int)((top.RunAtTicks - NowTicks()) * 1000 / Stopwatch.Frequency);
                if (remainingMs > 0) { Monitor.Wait(_lock, remainingMs); continue; }
                due = _pq.Dequeue();
            }

            _ = Task.Run(async () =>
            {
                await _concurrency.WaitAsync(ct);
                try { if (!due.Cancelled) due.Work(); }
                finally
                {
                    _concurrency.Release();
                    if (due.Interval is { } iv && !due.Cancelled && !ct.IsCancellationRequested)
                        Schedule(iv, due.Work, iv);
                }
            }, ct);
        }
    }, ct);
}
```

---

## 4. Production Anti-Patterns

| Anti-Pattern | Symptom | Why It Hurts | Production Fix |
| :--- | :--- | :--- | :--- |
| **`time.sleep(0.1)` polling loop** | Idle CPU burn + up to 100ms firing jitter | Wakes up 10×/sec even with 0 jobs; misses exact sub-100ms deadlines | Use `Condition.wait(timeout)` / `Monitor.Wait(lock, ms)` |
| **Using wall-clock `time.time()`** | Jobs stall or fire early during NTP / DST jumps | Wall clocks can step backward or forward unpredictably | Always schedule on `time.monotonic()` / `Stopwatch.GetTimestamp()` |
| **Running `job.fn()` on dispatcher thread** | One slow 5s job delays every other due job | Dispatcher blocks instead of popping the heap | Offload execution to a bounded `ThreadPoolExecutor` |
| **Unbounded `Thread().start()` per job** | `RuntimeError: can't start new thread` under bursts | Exhausts OS thread/memory limits during thundering herds | Cap concurrency with a `ThreadPoolExecutor` or `SemaphoreSlim` |

---

## 5. Interview Exercises & Q&A

<details>
<summary><b>Exercise 1 (Easy): Why Use `Condition.wait(timeout)` Instead of `sleep()` Polling?</b></summary>

**Question:** Why is `Condition.wait(timeout)` strictly better than a `while True: check_heap(); time.sleep(0.05)` loop?

**Answer:** Polling burns CPU when the heap is empty and introduces up to 50ms of firing jitter. `Condition.wait(timeout = next_run_at - now)` puts the dispatcher thread to sleep in the OS kernel with **0% CPU** and wakes it at the exact millisecond the top job is due—or immediately via `notify()` if a caller inserts an *earlier* job.
</details>

<details>
<summary><b>Exercise 2 (Medium): Fixed-Rate vs. Fixed-Delay Recurring Jobs</b></summary>

**Question:** A recurring job runs every 10 seconds, but one execution takes 12 seconds. What is the difference between **fixed-rate** and **fixed-delay** rescheduling?

**Answer:** **Fixed-rate** schedules the next run at `prev_run_at + 10s` (it tries to catch up, which can cause overlapping runs or a backlog). **Fixed-delay** schedules the next run at `completion_time + 10s` (guarantees a 10s quiet gap after each execution finishes, preventing overlap).
</details>

<details>
<summary><b>Exercise 3 (Hard): O(1) Cancellation Without Breaking the Min-Heap</b></summary>

**Question:** Removing an arbitrary item from a binary heap takes $O(n)$ search + $O(\log n)$ sift. How do you support $O(1)$ `cancel(job)`?

**Answer:** Use **lazy tombstone deletion**: set `job.cancelled = True` in $O(1)$. When the dispatcher peeks or pops `job` from the top of the heap, it checks `if job.cancelled:` and discards it in $O(\log n)$ without scanning the heap. (If cancelled jobs accumulate heavily, track `cancelled_count` and compact/rebuild the heap when it exceeds 50% of heap size.)
</details>


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Scheduler: Run Tasks in Order on a Clock You Control](/practice/code/sched-fake-clock-runner/):** ties, tasks in the past and tasks that schedule tasks.
- **[Scheduler: What Is Due, What Was Missed, and When Next](/practice/code/sched-fixed-rate-plan/):** catch up or skip after a pause.
- **[Scheduler: Cancel in O(1) With Tombstones and Compaction](/practice/code/sched-lazy-cancel-queue/):** mark dead, skip at the top, rebuild when needed.

More practice on the same ideas:

- **[Task Scheduler](/practice/code/lld-task-scheduler/):** build the heap and workers.
- **[Job Scheduler](/practice/code/lld-cron-scheduler/):** recurring jobs.
- **[Task Scheduling](/practice/code/task-scheduling/):** order tasks by time.
- **[Exponential Backoff with Full Jitter](/practice/code/backoff-schedule/):** compute when to run next.

For more practice, take the full quiz set [Task scheduler: the min-heap and the tie-breaker](/practice/quiz/lld-task-scheduler-heap-ties/) (16 questions).

---

## What you'd say in two minutes

> "I keep tasks in a min-heap keyed by run time, with an increasing counter so equal times run first come, first served and Python never has to compare the payloads. The dispatcher waits on a condition variable until the next due time and hands jobs to a bounded worker pool. I use a monotonic clock, and cancel by marking a task and discarding it when it reaches the top."

## One-page cheat sheet

```text
SCHEDULER  heap of (run_at, counter, task)
Tie        counter keeps equal times first come, first served
Past       a task due already runs on the next pass
Wait       Condition.wait(timeout) until the next run_at
Run        bounded worker pool, never on the dispatcher thread
Cancel     mark it, discard it when it reaches the top
Clock      monotonic, not wall time
```

## Check yourself

> [!cheatsheet] Delayed & Recurring Task Scheduler — Master Cheat Sheet
> ### 1. Min-Heap, Ties & Cancellation
> - **Min-Heap Key:** Store `(run_at, seq_counter, task)` in a min-heap so the earliest due task is always at `heap[0]`.
> - **Monotonic Tie-Breaker:** `itertools.count()` guarantees FIFO ordering when two tasks share the same `run_at` and prevents `TypeError` from comparing task payloads.
> - **O(1) Lazy Cancel:** Mark `task.cancelled = True` instead of scanning the heap; discard cancelled tasks when popped, and compact/rebuild if tombstones exceed 50%.
> - **Monotonic Clock & Condition:** Use `time.monotonic()` (immune to NTP/wall-clock jumps) and `Condition.wait(timeout)` so the dispatcher sleeps with 0% CPU until the next deadline or an earlier insert `notify()`.
>
> ### 2. Design & Interview Checklist
> - [ ] Execute due tasks on a bounded worker pool, never on the dispatcher thread
> - [ ] Distinguish fixed-rate (`prev_run_at + interval`) vs. fixed-delay (`completion_time + interval`) for recurring jobs
> - [ ] Run tasks scheduled in the past on the next pass rather than dropping them
> - [ ] Inject a fake/controllable clock so unit tests run deterministically without `sleep()`

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Task Scheduler Quiz](/practice/quiz/lld-sys-37-02-task-scheduler/).

<details>
<summary><strong>1. Why include an increasing <code>counter</code> in the heap tuple <code>(run_at, counter, task)</code>?</strong></summary>

When two tasks have the exact same <code>run_at</code>, Python's <code>heapq</code> compares the next element in the tuple. Without a unique integer counter, it tries to compare <code>task</code> objects/dicts and raises <code>TypeError</code>—and the counter also preserves FIFO order for equal deadlines.
</details>

<details>
<summary><strong>2. Why is <code>Condition.wait(timeout)</code> better than polling with <code>time.sleep(0.05)</code>?</strong></summary>

Polling burns CPU when idle and adds up to 50ms of firing jitter. <code>Condition.wait(next_run_at - now)</code> sleeps in the OS kernel with 0% CPU and wakes immediately on <code>notify()</code> if an earlier task is scheduled.
</details>

<details>
<summary><strong>3. How do you cancel a scheduled task in $O(1)$ without scanning the binary heap?</strong></summary>

Use lazy tombstone deletion: set <code>task.cancelled = True</code> in $O(1)$ and skip/discard it when it reaches the top of the heap, compacting the heap only if cancelled entries exceed a threshold (e.g., 50%).
</details>

<details>
<summary><strong>4. Why must the scheduler use a monotonic clock instead of wall-clock time?</strong></summary>

Wall-clock time (<code>time.time()</code> / <code>DateTime.UtcNow</code>) can jump forward or backward due to NTP sync or DST, causing tasks to fire prematurely or stall. Monotonic time only moves forward at a steady rate.
</details>

<details>
<summary><strong>5. What is the difference between fixed-rate and fixed-delay recurring scheduling?</strong></summary>

Fixed-rate schedules the next run at <code>prev_run_at + interval</code> (aiming for steady cadence, risking overlap if a run is slow), whereas fixed-delay schedules at <code>completion_time + interval</code> (guaranteeing a quiet gap between runs).
</details>

<details>
<summary><strong>6. Why shouldn't the dispatcher thread execute task callbacks directly?</strong></summary>

A slow or blocking task would stall the dispatcher loop and delay every other due task in the heap. Dispatching to a bounded worker pool keeps the timer loop responsive.
</details>

---

## Summary

- **Ordered heap:** Key pending jobs by `(run_at, counter, task)` in a min-heap for $O(\log n)$ scheduling and deterministic FIFO tie-breaking.
- **Zero-CPU waiting:** Use a monotonic clock with `Condition.wait(timeout)` and wake on earlier inserts via `notify()`.
- **Lazy cancellation:** Mark cancelled tasks as tombstones in $O(1)$ and discard them when popped, rebuilding only when tombstones accumulate.
- **Isolated execution:** Hand due tasks to a bounded worker pool and choose fixed-rate vs. fixed-delay explicitly for recurring jobs.

> [!check]
> - I can keep pending tasks in a min-heap keyed by run time
> - I can break ties with a counter so equal times run in order
> - I can cancel a task without scanning the heap
> - I can use a monotonic clock so a time jump does not fire everything
> - I can run due tasks on a bounded worker pool

## Go deeper on the site

- [37.1 · In-Memory Pub-Sub Broker (Topics, Subscribers & Offsets)](../01-in-memory-pub-sub/README.md): the previous lecture
- [Quiz: task scheduler](/practice/quiz/lld-task-scheduler-heap-ties/)
- [Track 37 overview](../README.md)

## Further reading

- [Python documentation: heapq, Heap queue algorithm](https://docs.python.org/3/library/heapq.html)
- [Amazon Builders' Library: Timeouts, retries and backoff with jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)

## Next

**[Back to the track overview](../README.md)**: pick the next track.
