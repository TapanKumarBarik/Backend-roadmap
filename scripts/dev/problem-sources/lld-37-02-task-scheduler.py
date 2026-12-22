# LLD 37.2 (Task scheduler): a deterministic scheduler on a fake clock, the arithmetic of fixed-rate runs with a catch-up or skip policy, and a heap with lazy cancellation and compaction.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-37-02-task-scheduler.py
LECTURE = 'lld/37-pub-sub-and-task-scheduler/02-task-scheduler/README.md'

PROBLEMS = [
P(
    slug='sched-fake-clock-runner', title='Scheduler: Run Tasks in Order on a Clock You Control', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Build a scheduler whose time is a number you advance by hand, so tie-breaking, tasks in the past and tasks that schedule more tasks are all testable without sleeping.',
    related=[
        {'slug': 'lld-task-scheduler', 'why': 'The real scheduler with workers.'},
        {'slug': 'task-scheduling', 'why': 'Ordering tasks by time.'},
    ],
    statement=r'''A scheduler tested with `time.sleep` is slow and flaky. Give it a **clock you control**. Write `Scheduler(start=0)`.

- `start` and every time are numbers (`int` or `float`, not `bool`), otherwise `TypeError`. `now` is a plain attribute holding the current time, initially `start`.
- `schedule(at, task)`: `task` must be callable (`TypeError`). Stores it to run at time `at` and returns its **id**: 1 for the first task, then 2, 3, and so on.
- `run_until(t)`: `t` must not be before `now` (`ValueError`). Run every task whose time is `<= t`, in order of `(at, id)`: earlier time first, and for the **same time** the earlier id first. Before running a task set `now` to `max(now, at)`, so a task scheduled in the past runs "now" and time never goes backwards. A task may schedule more tasks; any that fall due (`<= t`) run in this same call. A task that raises is recorded as an error and does not stop the others. When done, set `now = t`.
  Return the list of `(ran_at, id, status)` in run order, with `status` `"ok"` or `"error"`, where `ran_at` is the value of `now` when the task ran.
- `pending()`: how many tasks have not run yet.

**Example**

```python
s = Scheduler()
s.schedule(5, lambda: None); s.schedule(2, lambda: None)
s.run_until(10)    # [(2, 2, 'ok'), (5, 1, 'ok')]
```''',
    starter=r'''class Scheduler:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

s = Scheduler()
assert s.now == 0 and s.pending() == 0 and s.run_until(5) == [] and s.now == 5
a = s.schedule(8, lambda: None)
b = s.schedule(6, lambda: None)
assert (a, b) == (1, 2) and s.pending() == 2
assert s.run_until(7) == [(6, 2, "ok")] and s.now == 7 and s.pending() == 1
assert s.run_until(8) == [(8, 1, "ok")] and s.now == 8 and s.pending() == 0
t = Scheduler(100)
assert t.now == 100
seen = []
for name in ("x", "y", "z"):
    t.schedule(110, lambda n=name: seen.append(n))
t.schedule(105, lambda: seen.append("early"))
assert t.run_until(109) == [(105, 4, "ok")] and seen == ["early"] and t.pending() == 3
assert t.run_until(110) == [(110, 1, "ok"), (110, 2, "ok"), (110, 3, "ok")] and seen == ["early", "x", "y", "z"]
past = Scheduler(50)
past.schedule(10, lambda: None)
past.schedule(30, lambda: None)
assert past.run_until(50) == [(50, 1, "ok"), (50, 2, "ok")]
late = Scheduler(0)
late.run_until(20)
late.schedule(5, lambda: None)
assert late.run_until(20) == [(20, 1, "ok")] and late.now == 20
future = Scheduler()
future.schedule(10, lambda: None)
assert future.run_until(9) == [] and future.pending() == 1 and future.now == 9
order = []
chain = Scheduler()
def first():
    order.append("first")
    chain.schedule(3, lambda: order.append("child"))
    chain.schedule(2, lambda: order.append("child-late"))
chain.schedule(1, first)
chain.schedule(4, lambda: order.append("four"))
chain.schedule(9, lambda: order.append("nine"))
assert chain.run_until(4) == [(1, 1, "ok"), (2, 5, "ok"), (3, 4, "ok"), (4, 2, "ok")]
assert order == ["first", "child-late", "child", "four"] and chain.pending() == 1
assert chain.run_until(9)[-1][2] == "ok" and order[-1] == "nine"
def boom():
    raise RuntimeError("x")
e = Scheduler()
ran = []
e.schedule(1, lambda: ran.append(1))
e.schedule(2, boom)
e.schedule(3, lambda: ran.append(3))
assert e.run_until(5) == [(1, 1, "ok"), (2, 2, "error"), (3, 3, "ok")] and ran == [1, 3] and e.pending() == 0
f = Scheduler(0.5)
f.schedule(1.5, lambda: None)
f.schedule(1, lambda: None)
assert f.run_until(1.5) == [(1, 2, "ok"), (1.5, 1, "ok")] and f.now == 1.5
st = Scheduler()
st.run_until(10)
assert raises(ValueError, st.run_until, 9) and st.now == 10
assert st.run_until(10) == []
other = Scheduler()
assert other.schedule(1, lambda: None) == 1 and other.pending() == 1 and st.pending() == 0
assert raises(TypeError, Scheduler, "0") and raises(TypeError, Scheduler, True) and raises(TypeError, Scheduler, None)
assert raises(TypeError, st.schedule, "5", print) and raises(TypeError, st.schedule, True, print) and raises(TypeError, st.schedule, None, print)
assert raises(TypeError, st.schedule, 5, "task") and raises(TypeError, st.schedule, 5, None)
assert raises(TypeError, st.run_until, "9") and raises(TypeError, st.run_until, True) and raises(TypeError, st.run_until, None)
assert st.pending() == 0''',
    solution=r'''import heapq


def _number(value):
    if type(value) not in (int, float):
        raise TypeError("a time is a number")
    return value


class Scheduler:
    def __init__(self, start=0):
        self.now = _number(start)
        self._heap = []
        self._next = 1

    def schedule(self, at, task):
        _number(at)
        if not callable(task):
            raise TypeError("a task must be callable")
        task_id = self._next
        self._next += 1
        heapq.heappush(self._heap, (at, task_id, task))
        return task_id

    def run_until(self, t):
        _number(t)
        if t < self.now:
            raise ValueError("time cannot go backwards")
        ran = []
        while self._heap and self._heap[0][0] <= t:
            at, task_id, task = heapq.heappop(self._heap)
            self.now = max(self.now, at)
            try:
                task()
                status = "ok"
            except Exception:
                status = "error"
            ran.append((self.now, task_id, status))
        self.now = t
        return ran

    def pending(self):
        return len(self._heap)''',
    explanation=r'''Everything that makes a scheduler hard to test comes from the real clock, so the clock is replaced by a number. `run_until(t)` is "let time pass up to `t`", and the whole behaviour becomes a pure function of what was scheduled: same input, same order, no sleeping, no flakiness.

The ordering rule is the heart of it: the heap key is `(at, id)`. The **id** is the tie-breaker, so two tasks at the same time run first come, first served, and Python never has to compare two callables (which would raise `TypeError` the day two keys tie). A task scheduled in the past is not run "back then": `now = max(now, at)` keeps time monotonic, which is the same reason real schedulers use a monotonic clock. And because a running task may add tasks, the loop re-reads the heap each time instead of working from a precomputed list.''',
    hints=[
        r'''Push `(at, id, task)` tuples with `heapq`; the unique id means tasks themselves are never compared.''',
        r'''Loop while the smallest entry's time is `<= t`, and update `now` with `max(now, at)` before running it.''',
        r'''Catch `Exception` around the task call and record `"error"`; set `now = t` at the end.''',
    ],
),
P(
    slug='sched-fixed-rate-plan', title='Scheduler: What Is Due, What Was Missed, and When Next', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Work out the runs of a fixed-rate recurring job that are due at a given moment, with a policy to catch up on every missed run or to skip to the latest, and the time of the next one.',
    related=[
        {'slug': 'lld-cron-scheduler', 'why': 'Recurring jobs in a full scheduler.'},
        {'slug': 'backoff-schedule', 'why': 'Another schedule computed as arithmetic.'},
    ],
    statement=r'''A recurring job is scheduled at `first`, `first + interval`, `first + 2 * interval`, and so on (**fixed rate**: the times do not drift with how long a run takes). After a pause, the job has to decide what to do about the runs it missed. Write `due_runs(first, interval, last_done, now, policy)`.

- `first`, `now`: integers (not `bool`). `interval`: an integer of at least 1. Wrong types are a `TypeError`; an `interval` below 1 is a `ValueError`.
- `last_done`: `None` if no run has completed, otherwise the **scheduled time** of the last completed run. It must be one of the scheduled times (`first + k * interval`, `k >= 0`) and not after `now`, otherwise `ValueError`.
- `policy`: `"catch_up"` or `"skip"` (`ValueError` otherwise).

The runs that are **due** are the scheduled times after `last_done` (all of them if `last_done` is `None`) up to and **including** `now`.

Return `(due, next_time)`:

- `due`: with `"catch_up"`, the list of all due times in order; with `"skip"`, only the **latest** due time (a list of zero or one element), since the missed ones are dropped.
- `next_time`: the first scheduled time **strictly after** `now`.

**Example**

```python
due_runs(0, 10, 20, 55, "catch_up")    # ([30, 40, 50], 60)
due_runs(0, 10, 20, 55, "skip")        # ([50], 60)
```''',
    starter=r'''def due_runs(first, interval, last_done, now, policy):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert due_runs(0, 10, 20, 55, "catch_up") == ([30, 40, 50], 60)
assert due_runs(0, 10, 20, 55, "skip") == ([50], 60)
assert due_runs(0, 10, None, 25, "catch_up") == ([0, 10, 20], 30)
assert due_runs(0, 10, None, 25, "skip") == ([20], 30)
assert due_runs(5, 10, None, 4, "catch_up") == ([], 5) and due_runs(5, 10, None, 4, "skip") == ([], 5)
assert due_runs(5, 10, None, 5, "catch_up") == ([5], 15) and due_runs(5, 10, None, 5, "skip") == ([5], 15)
assert due_runs(5, 10, None, 14, "catch_up") == ([5], 15)
assert due_runs(5, 10, None, 15, "catch_up") == ([5, 15], 25)
assert due_runs(0, 10, 50, 55, "catch_up") == ([], 60) and due_runs(0, 10, 50, 55, "skip") == ([], 60)
assert due_runs(0, 10, 50, 60, "catch_up") == ([60], 70) and due_runs(0, 10, 50, 60, "skip") == ([60], 70)
assert due_runs(0, 10, 50, 50, "catch_up") == ([], 60)
assert due_runs(0, 10, 0, 0, "catch_up") == ([], 10)
assert due_runs(0, 10, 0, 100, "catch_up") == ([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], 110)
assert due_runs(0, 10, 0, 100, "skip") == ([100], 110)
assert due_runs(100, 7, None, 120, "catch_up") == ([100, 107, 114], 121)
assert due_runs(100, 7, 107, 120, "skip") == ([114], 121)
assert due_runs(3, 1, None, 5, "catch_up") == ([3, 4, 5], 6) and due_runs(3, 1, 4, 5, "catch_up") == ([5], 6)
assert due_runs(-20, 10, None, -5, "catch_up") == ([-20, -10], 0) and due_runs(-20, 10, -10, 0, "skip") == ([0], 10)
assert due_runs(0, 1000, None, 999, "catch_up") == ([0], 1000)
assert due_runs(0, 1000, 0, 999, "catch_up") == ([], 1000)
assert due_runs(2, 5, 7, 7, "catch_up") == ([], 12)
assert raises(TypeError, due_runs, "0", 10, None, 5, "skip") and raises(TypeError, due_runs, 0, 10.0, None, 5, "skip") and raises(TypeError, due_runs, 0, 10, None, 5.5, "skip") and raises(TypeError, due_runs, True, 10, None, 5, "skip")
assert raises(TypeError, due_runs, 0, True, None, 5, "skip") and raises(TypeError, due_runs, 0, 10, None, True, "skip") and raises(TypeError, due_runs, 0, 10, "20", 55, "skip") and raises(TypeError, due_runs, 0, 10, 20.0, 55, "skip")
assert raises(ValueError, due_runs, 0, 0, None, 5, "skip") and raises(ValueError, due_runs, 0, -3, None, 5, "skip")
assert raises(ValueError, due_runs, 0, 10, 25, 55, "skip") and raises(ValueError, due_runs, 0, 10, 60, 55, "skip") and raises(ValueError, due_runs, 5, 10, 0, 55, "skip") and raises(ValueError, due_runs, 5, 10, -5, 55, "skip")
assert raises(ValueError, due_runs, 0, 10, None, 5, "all") and raises(ValueError, due_runs, 0, 10, None, 5, "") and raises(ValueError, due_runs, 0, 10, None, 5, None)''',
    solution=r'''def due_runs(first, interval, last_done, now, policy):
    for value in (first, interval, now):
        if type(value) is not int:
            raise TypeError("first, interval and now are integers")
    if last_done is not None and type(last_done) is not int:
        raise TypeError("last_done is None or an integer")
    if interval < 1:
        raise ValueError("interval must be at least 1")
    if policy not in ("catch_up", "skip"):
        raise ValueError("unknown policy")
    if last_done is None:
        start = 0
    else:
        if last_done < first or (last_done - first) % interval != 0 or last_done > now:
            raise ValueError("last_done must be a scheduled time that is not after now")
        start = (last_done - first) // interval + 1
    if now < first:
        return [], first
    last = (now - first) // interval
    times = [first + k * interval for k in range(start, last + 1)]
    if policy == "skip":
        times = times[-1:]
    return times, first + (last + 1) * interval''',
    explanation=r'''A fixed-rate job lives on a grid of times, `first + k * interval`, and everything else is counting grid points. The last completed run is a grid point `last_done`, "now" falls between two grid points, and the due runs are exactly the grid points in between. Validating that `last_done` really **is** a grid point catches a bug in the caller early: a stored value of 25 on a 10-second grid means the bookkeeping is wrong.

The policy is a product decision, not a technical one. `catch_up` runs every missed run (right for "charge each daily subscription that was due"), `skip` keeps only the latest (right for "refresh the cache": running it ten times in a row after downtime helps nobody). `next_time` is computed from the grid, not from `now + interval`, which is what stops a fixed-rate job from drifting.''',
    hints=[
        r'''Number the grid points `k = 0, 1, 2, ...`; the last due one is `(now - first) // interval`.''',
        r'''The first due one is `0` when `last_done` is `None`, otherwise one after `last_done`'s index.''',
        r'''Handle `now < first` before dividing, since the index would be negative.''',
    ],
),
P(
    slug='sched-lazy-cancel-queue', title='Scheduler: Cancel in O(1) With Tombstones and Compaction', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Cancel a task in a heap without searching for it: mark it dead, skip it when it reaches the top, and rebuild the heap when too many dead entries pile up.',
    related=[
        {'slug': 'lld-task-scheduler', 'why': 'The scheduler that needs cancellation.'},
        {'slug': 'lru-cache', 'why': 'Another structure with lazy removal tricks.'},
    ],
    statement=r'''Removing an arbitrary item from a heap is O(n). Support `cancel` in O(1) by marking the task dead and discarding it later. Write `CancelableQueue`.

- `push(at, name)`: `at` is a number (`int` or `float`, not `bool`; `TypeError` otherwise) and `name` a non-empty string (`ValueError`). Returns a **handle**: 1 for the first push, then 2, 3, and so on. Entries are ordered by `(at, handle)`.
- `cancel(handle)`: marks that task dead and returns `True`. A handle that is unknown, already cancelled or already popped returns `False`. After cancelling, if the number of dead entries still physically in the heap is **more than half** of the heap size (`dead * 2 > heap_size()`), rebuild the heap from the live entries only (**compaction**).
- `peek()`: `(at, name)` of the next live task, or `None` if there is none. It discards dead entries found at the top.
- `pop_due(now)`: `now` is a number (`TypeError`). Removes and returns, in order, the names of all live tasks with `at <= now`; dead entries met on the way are discarded.
- `len(queue)`: the number of live tasks. `heap_size()`: the number of entries physically in the heap, dead ones included.''',
    starter=r'''class CancelableQueue:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

q = CancelableQueue()
assert len(q) == 0 and q.heap_size() == 0 and q.peek() is None and q.pop_due(100) == []
h1, h2, h3 = q.push(5, "five"), q.push(1, "one"), q.push(3, "three")
assert (h1, h2, h3) == (1, 2, 3) and len(q) == 3 and q.heap_size() == 3
assert q.peek() == (1, "one") and q.peek() == (1, "one") and len(q) == 3
assert q.pop_due(0) == [] and q.pop_due(1) == ["one"] and len(q) == 2
assert q.pop_due(4) == ["three"] and q.pop_due(4) == [] and q.pop_due(5) == ["five"] and len(q) == 0
assert q.cancel(h1) is False and q.cancel(h2) is False and q.cancel(99) is False
t = CancelableQueue()
a, b, c, d = t.push(1, "a"), t.push(2, "b"), t.push(2, "c"), t.push(3, "d")
assert t.cancel(b) is True and len(t) == 3 and t.heap_size() == 4
assert t.cancel(b) is False and len(t) == 3
assert t.pop_due(2) == ["a", "c"] and len(t) == 1 and t.pop_due(3) == ["d"]
tie = CancelableQueue()
for name in ("x", "y", "z"):
    tie.push(7, name)
assert tie.pop_due(7) == ["x", "y", "z"]
top = CancelableQueue()
p1, p2, p3 = top.push(1, "one"), top.push(2, "two"), top.push(3, "three")
assert top.cancel(p1) is True and top.heap_size() == 3
assert top.peek() == (2, "two") and top.heap_size() == 2 and len(top) == 2
top.cancel(p2)
assert top.heap_size() == 2 and top.peek() == (3, "three") and top.heap_size() == 1 and top.pop_due(10) == ["three"]
r = CancelableQueue()
ra, rb, rc, rd = [r.push(i, n) for i, n in enumerate("abcd")]
r.cancel(ra)
assert r.peek() == (1, "b") and r.heap_size() == 3
r.cancel(rd)
assert r.heap_size() == 3 and len(r) == 2
cq = CancelableQueue()
hs = [cq.push(i, "n" + str(i)) for i in range(10)]
for h in hs[5:9]:
    cq.cancel(h)
assert len(cq) == 6 and cq.heap_size() == 10
assert cq.cancel(hs[9]) is True and len(cq) == 5 and cq.heap_size() == 10
cq2 = CancelableQueue()
hs2 = [cq2.push(i, "n" + str(i)) for i in range(10)]
for h in hs2[:5]:
    cq2.cancel(h)
assert cq2.heap_size() == 10 and len(cq2) == 5
cq2.cancel(hs2[5])
assert cq2.heap_size() == 4 and len(cq2) == 4
cq2.cancel(hs2[9])
assert cq2.heap_size() == 4 and len(cq2) == 3
assert cq2.pop_due(100) == ["n6", "n7", "n8"] and cq2.heap_size() == 0
cq2.push(1, "again")
assert cq2.peek() == (1, "again") and cq2.heap_size() == 1
order_q = CancelableQueue()
oh = [order_q.push(at, "n" + str(i + 1)) for i, at in enumerate([7, 6, 2, 8, 4, 5, 1])]
for h in (6, 7, 2, 4):
    order_q.cancel(h)
assert order_q.pop_due(100) == ["n3", "n5", "n1"]
two = CancelableQueue()
x1, x2 = two.push(1, "x1"), two.push(2, "x2")
two.cancel(x1)
assert two.heap_size() == 2 and two.cancel(x2) is True and two.heap_size() == 0 and len(two) == 0 and two.peek() is None
mix = CancelableQueue()
m = [mix.push(5 - i, "m" + str(i)) for i in range(5)]
mix.cancel(m[4])
assert mix.peek() == (2, "m3") and mix.pop_due(3) == ["m3", "m2"]
assert mix.pop_due(10) == ["m1", "m0"]
fl = CancelableQueue()
fl.push(1.5, "half")
fl.push(1, "one")
assert fl.pop_due(1.2) == ["one"] and fl.pop_due(1.5) == ["half"]
n = CancelableQueue()
hn = n.push(1, "gone")
assert n.pop_due(1) == ["gone"] and n.cancel(hn) is False and n.heap_size() == 0
assert raises(TypeError, q.push, "1", "x") and raises(TypeError, q.push, True, "x") and raises(TypeError, q.push, None, "x")
assert raises(ValueError, q.push, 1, "") and raises(ValueError, q.push, 1, None) and raises(ValueError, q.push, 1, 5)
assert raises(TypeError, q.pop_due, "5") and raises(TypeError, q.pop_due, True) and raises(TypeError, q.pop_due, None)
assert len(q) == 0 and q.heap_size() == 0''',
    solution=r'''import heapq


def _number(value):
    if type(value) not in (int, float):
        raise TypeError("a time is a number")


class CancelableQueue:
    def __init__(self):
        self._heap = []
        self._live = {}
        self._next = 1
        self._dead = 0

    def push(self, at, name):
        _number(at)
        if not isinstance(name, str) or not name:
            raise ValueError("name must be a non-empty string")
        handle = self._next
        self._next += 1
        heapq.heappush(self._heap, (at, handle, name))
        self._live[handle] = name
        return handle

    def cancel(self, handle):
        if handle not in self._live:
            return False
        del self._live[handle]
        self._dead += 1
        if self._dead * 2 > len(self._heap):
            self._heap = [entry for entry in self._heap if entry[1] in self._live]
            heapq.heapify(self._heap)
            self._dead = 0
        return True

    def _drop_dead_top(self):
        while self._heap and self._heap[0][1] not in self._live:
            heapq.heappop(self._heap)
            self._dead -= 1

    def peek(self):
        self._drop_dead_top()
        if not self._heap:
            return None
        return self._heap[0][0], self._heap[0][2]

    def pop_due(self, now):
        _number(now)
        due = []
        while True:
            self._drop_dead_top()
            if not self._heap or self._heap[0][0] > now:
                break
            _, handle, name = heapq.heappop(self._heap)
            del self._live[handle]
            due.append(name)
        return due

    def __len__(self):
        return len(self._live)

    def heap_size(self):
        return len(self._heap)''',
    explanation=r'''A binary heap only guarantees the **top**; finding an arbitrary entry to delete means scanning all `n` of them. The trick is to delay the work: `cancel` just takes the task out of the `live` set (O(1)) and leaves a **tombstone** in the heap. The dead entry costs nothing until it reaches the top, where `peek` or `pop_due` throws it away in O(log n), the same price it would have cost to pop anyway.

The only danger is a workload that cancels far more than it runs: the heap would fill with tombstones and use memory for nothing. Compaction bounds that. Once more than half of the entries are dead, one pass rebuilds the heap from the live ones, so the work is paid for by the cancels that caused it (amortised O(1) each) and the heap is never more than about twice the live size. The `dead` counter must be kept exact in every place a tombstone leaves the heap, or the half-way test drifts.''',
    hints=[
        r'''Keep a dict of live handles; a heap entry whose handle is not in it is a tombstone.''',
        r'''Count tombstones still in the heap, and decrement the count whenever you pop one.''',
        r'''After a cancel, if `dead * 2 > len(heap)`, filter out the dead entries, `heapify`, and reset the count to 0.''',
    ],
),
]
