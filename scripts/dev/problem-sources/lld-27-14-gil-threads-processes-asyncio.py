# LLD 27.14 (The GIL, Threads, Processes and asyncio): everything here is deterministic. A round-robin "thread" scheduler with locks, a rule-based choice of concurrency tool, and a small executor with futures.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-14-gil-threads-processes-asyncio.py
LECTURE = 'lld/27-python-interview/14-the-gil-threads-processes-and-asyncio/README.md'

PROBLEMS = [
P(
    slug='gil-lock-scheduler', title='Concurrency: A Round-Robin Scheduler with Locks and Deadlock Detection', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Run generator "threads" in turns, give them locks, show how a lost update happens without a lock, and report a deadlock instead of hanging.',
    related=[
        {'slug': 'lost-update-interleavings', 'why': 'The same lost update, listed by hand.'},
        {'slug': 'ordered-transfer', 'why': 'Lock ordering avoids the deadlock this scheduler detects.'},
    ],
    statement=r'''Real threads are not deterministic, so simulate them. A "thread" is a generator function; every `yield` is a point where the scheduler may switch to another thread. Code between two yields runs without interruption.

Write `Deadlock` and `run_threads(threads)`. `threads` is a list of `(name, make)` pairs where `make()` returns the generator; names must be unique, else `ValueError`.

The scheduler works in **passes**. In a pass it visits the unfinished threads in list order and gives each one **one turn**:

- A thread that is **waiting for a lock** is not resumed. If that lock is free now, the thread takes it (that is its whole turn); otherwise it is skipped.
- Any other thread is resumed with `next(...)` and runs to its next `yield`. What it yields is the operation:
  - `None`: just a switch point.
  - `("acquire", lock)`: if the lock is free the thread owns it now, otherwise the thread starts waiting for it. Locks are not re-entrant: acquiring a lock you hold waits forever.
  - `("release", lock)`: frees the lock. If the thread does not hold it, raise `RuntimeError`.
  - anything else: `ValueError`.
- If the generator finishes during its turn, the thread is done. If it still holds a lock, raise `RuntimeError`.

`run_threads` returns the list of thread names in the order they finished.

If a whole pass makes **no progress** (every unfinished thread is waiting for a lock that is held), raise `Deadlock`. It is an `Exception` with `waiting`, a dict `{thread name: lock}`, and the message `"deadlock: A waits for y, B waits for x"` (threads sorted by name, joined with `", "`).

**Example**

```python
def worker(shared):
    value = shared["n"]
    yield
    shared["n"] = value + 1
# two such workers on {"n": 0} end with n == 1: one update was lost
```''',
    starter=r'''class Deadlock(Exception):
    ...


def run_threads(threads):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def unsafe(shared):
    value = shared["n"]
    yield
    shared["n"] = value + 1
shared = {"n": 0}
assert run_threads([("A", lambda: unsafe(shared)), ("B", lambda: unsafe(shared))]) == ["A", "B"]
assert shared["n"] == 1
def safe(shared):
    yield ("acquire", "L")
    value = shared["n"]
    yield
    shared["n"] = value + 1
    yield ("release", "L")
shared = {"n": 0}
assert run_threads([("A", lambda: safe(shared)), ("B", lambda: safe(shared))]) == ["A", "B"]
assert shared["n"] == 2
shared = {"n": 0}
threads = [(name, (lambda: safe(shared))) for name in ("t1", "t2", "t3", "t4")]
assert run_threads(threads) == ["t1", "t2", "t3", "t4"] and shared["n"] == 4
log = []
def steps(name, count):
    for i in range(count):
        log.append(name + str(i))
        yield
assert run_threads([("A", lambda: steps("a", 2)), ("B", lambda: steps("b", 3))]) == ["A", "B"]
assert log == ["a0", "b0", "a1", "b1", "b2"]
assert run_threads([("A", lambda: steps("a", 2)), ("B", lambda: steps("b", 1))]) == ["B", "A"]
log = []
def holder():
    yield ("acquire", "L")
    log.append("holder has L")
    yield
    log.append("holder still has L")
    yield
    yield ("release", "L")
    log.append("holder released")
def waiter():
    yield ("acquire", "L")
    log.append("waiter has L")
    yield ("release", "L")
assert run_threads([("H", holder), ("W", waiter)]) == ["H", "W"]
assert log == ["holder has L", "holder still has L", "holder released", "waiter has L"]
def grab(first, second, log, name):
    yield ("acquire", first)
    yield
    yield ("acquire", second)
    log.append(name)
    yield ("release", second)
    yield ("release", first)
log = []
try:
    run_threads([("A", lambda: grab("x", "y", log, "A")), ("B", lambda: grab("y", "x", log, "B"))])
except Deadlock as error:
    assert error.waiting == {"A": "y", "B": "x"} and log == []
    assert str(error) == "deadlock: A waits for y, B waits for x"
else:
    raise AssertionError("opposite lock order must deadlock")
log = []
assert run_threads([("A", lambda: grab("x", "y", log, "A")), ("B", lambda: grab("x", "y", log, "B"))]) == ["A", "B"] and log == ["A", "B"]
def twice():
    yield ("acquire", "L")
    yield ("acquire", "L")
try:
    run_threads([("T", twice)])
except Deadlock as error:
    assert error.waiting == {"T": "L"}
else:
    raise AssertionError("a lock is not re-entrant")
def quick():
    yield
log = []
try:
    run_threads([("A", lambda: grab("x", "y", log, "A")), ("Q", quick), ("B", lambda: grab("y", "x", log, "B"))])
except Deadlock as error:
    assert error.waiting == {"A": "y", "B": "x"} and "Q" not in error.waiting
else:
    raise AssertionError("a deadlock among two threads must be reported")
def finishes_holding():
    yield ("acquire", "L")
assert raises(RuntimeError, run_threads, [("X", finishes_holding)])
def bad_release():
    yield ("release", "L")
assert raises(RuntimeError, run_threads, [("X", bad_release)])
def steals():
    yield ("release", "L")
assert raises(RuntimeError, run_threads, [("O", finishes_holding), ("S", steals)])
def odd(op):
    def make():
        yield op
    return make
for op in (("grab", "L"), "acquire", 5, ("acquire",)):
    assert raises(ValueError, run_threads, [("X", odd(op))]), op
assert raises(ValueError, run_threads, [("A", quick), ("A", quick)])
assert run_threads([]) == []
def empty():
    return
    yield
assert run_threads([("E", empty), ("Q", quick)]) == ["E", "Q"]''',
    solution=r'''class Deadlock(Exception):
    def __init__(self, waiting):
        names = ", ".join(f"{thread} waits for {lock}" for thread, lock in sorted(waiting.items()))
        super().__init__("deadlock: " + names)
        self.waiting = waiting


def run_threads(threads):
    names = [name for name, _ in threads]
    if len(set(names)) != len(names):
        raise ValueError("thread names must be unique")
    gens = {name: make() for name, make in threads}
    owner = {}
    waiting = {}
    finished = []
    active = list(names)
    while active:
        progress = False
        for name in list(active):
            if name in waiting:
                lock = waiting[name]
                if lock not in owner:
                    owner[lock] = name
                    del waiting[name]
                    progress = True
                continue
            progress = True
            try:
                op = next(gens[name])
            except StopIteration:
                held = sorted(str(lock) for lock, who in owner.items() if who == name)
                if held:
                    raise RuntimeError(f"{name} finished while holding {held[0]}")
                active.remove(name)
                finished.append(name)
                continue
            if op is None:
                continue
            if type(op) is not tuple or len(op) != 2 or op[0] not in ("acquire", "release"):
                raise ValueError("unknown operation")
            kind, lock = op
            if kind == "acquire":
                if lock in owner:
                    waiting[name] = lock
                else:
                    owner[lock] = name
            else:
                if owner.get(lock) != name:
                    raise RuntimeError(f"{name} does not hold {lock}")
                del owner[lock]
        if not progress:
            raise Deadlock(dict(waiting))
    return finished''',
    explanation=r'''The scheduler is the interpreter's thread switching with the randomness removed. The unlocked workers show the lost update: both read 0, both write 1. The lock makes the read-modify-write one critical section, so the second thread waits until the first releases. A deadlock is simply a pass where every live thread is waiting: with opposite lock order each holds what the other wants. The fix the lecture gives is the same in real code: take locks in one global order.''',
    hints=[
        r'''Keep three things: who owns each lock, which lock each waiting thread wants, and the list of unfinished threads.''',
        r'''A pass makes progress if any thread ran, took a lock it was waiting for, or finished.''',
        r'''Code between two `yield`s is one atomic step, so `next(gen)` is one turn.''',
    ],
),
P(
    slug='gil-choose-concurrency', title='Concurrency: Pick Threads, Processes or asyncio', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Turn the interview rule "choose by what the work waits on" into a function that validates its input and returns the tool and the worker count.',
    related=[
        {'slug': 'striped-counters', 'why': 'Once you picked threads, shared state needs care.'},
        {'slug': 'lld-cooperative-event-loop', 'why': 'What the asyncio choice runs on.'},
    ],
    statement=r'''Write `choose_tool(workload)` that returns `{"tool": ..., "workers": ...}`.

`workload` is a dict with these keys:

- `"kind"`: `"io"` (mostly waiting on network or disk), `"cpu"` (mostly computing) or `"mixed"`.
- `"tasks"`: how many independent tasks, an `int` of at least 1 (a `bool` is not accepted).
- `"blocking_library"`: `True` if the only client library you have blocks (not async), else `False`.
- `"releases_gil"`: `True` if the heavy work is native code that releases the GIL (for example NumPy), else `False`.
- `"cpus"`: the number of CPU cores, an `int` of at least 1.

Anything else (a missing key, a wrong type, an unknown kind, a non-dict) raises `ValueError`. `blocking_library` and `releases_gil` must be real booleans.

Rules:

1. `"cpu"` and `releases_gil`: `"threads"`, with `min(tasks, cpus)` workers.
2. `"cpu"` and not `releases_gil`: `"processes"`, with `min(tasks, cpus)` workers (the GIL stops threads from using more than one core).
3. `"io"` with **at most 10** tasks, or `blocking_library`: `"threads"`, with `min(tasks, 32)` workers.
4. `"io"` with more than 10 tasks and no blocking library: `"asyncio"`, with `workers` equal to `1` (one thread, one event loop).
5. `"mixed"`: `"asyncio+processes"`, with `min(tasks, cpus)` workers for the CPU part.''',
    starter=r'''def choose_tool(workload):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def w(kind="io", tasks=5, blocking_library=False, releases_gil=False, cpus=4):
    return {"kind": kind, "tasks": tasks, "blocking_library": blocking_library, "releases_gil": releases_gil, "cpus": cpus}
assert choose_tool(w("cpu", 100, releases_gil=True, cpus=8)) == {"tool": "threads", "workers": 8}
assert choose_tool(w("cpu", 3, releases_gil=True, cpus=8)) == {"tool": "threads", "workers": 3}
assert choose_tool(w("cpu", 100, cpus=4)) == {"tool": "processes", "workers": 4}
assert choose_tool(w("cpu", 2, cpus=4)) == {"tool": "processes", "workers": 2}
assert choose_tool(w("cpu", 1, cpus=1)) == {"tool": "processes", "workers": 1}
assert choose_tool(w("cpu", 50, blocking_library=True, cpus=2)) == {"tool": "processes", "workers": 2}
assert choose_tool(w("io", 5)) == {"tool": "threads", "workers": 5}
assert choose_tool(w("io", 10)) == {"tool": "threads", "workers": 10}
assert choose_tool(w("io", 11)) == {"tool": "asyncio", "workers": 1}
assert choose_tool(w("io", 1000)) == {"tool": "asyncio", "workers": 1}
assert choose_tool(w("io", 11, blocking_library=True)) == {"tool": "threads", "workers": 11}
assert choose_tool(w("io", 32, blocking_library=True)) == {"tool": "threads", "workers": 32}
assert choose_tool(w("io", 33, blocking_library=True)) == {"tool": "threads", "workers": 32}
assert choose_tool(w("io", 1000, blocking_library=True, cpus=2)) == {"tool": "threads", "workers": 32}
assert choose_tool(w("io", 1000, releases_gil=True)) == {"tool": "asyncio", "workers": 1}
assert choose_tool(w("mixed", 100, cpus=4)) == {"tool": "asyncio+processes", "workers": 4}
assert choose_tool(w("mixed", 2, cpus=4)) == {"tool": "asyncio+processes", "workers": 2}
base = w()
for key in ("kind", "tasks", "blocking_library", "releases_gil", "cpus"):
    broken = dict(base)
    del broken[key]
    assert raises(ValueError, choose_tool, broken), key
for bad in ("gpu", "IO", None, 5):
    assert raises(ValueError, choose_tool, w(bad)), bad
for bad in (0, -1, 2.5, "5", None, True):
    assert raises(ValueError, choose_tool, w("io", bad)), bad
for bad in (0, -2, 1.5, None, True):
    assert raises(ValueError, choose_tool, w("cpu", 5, cpus=bad)), bad
for bad in (1, 0, "yes", None):
    assert raises(ValueError, choose_tool, w("io", 5, blocking_library=bad)), bad
    assert raises(ValueError, choose_tool, w("cpu", 5, releases_gil=bad)), bad
assert raises(ValueError, choose_tool, [("kind", "io")])
assert raises(ValueError, choose_tool, None)
extra = w("io", 5)
extra["note"] = "ignored"
assert choose_tool(extra) == {"tool": "threads", "workers": 5}''',
    solution=r'''def choose_tool(workload):
    if type(workload) is not dict:
        raise ValueError("workload must be a dict")
    try:
        kind = workload["kind"]
        tasks = workload["tasks"]
        blocking = workload["blocking_library"]
        releases = workload["releases_gil"]
        cpus = workload["cpus"]
    except KeyError as error:
        raise ValueError("missing key " + str(error)) from error
    if kind not in ("io", "cpu", "mixed"):
        raise ValueError("unknown kind")
    for number in (tasks, cpus):
        if type(number) is not int or number < 1:
            raise ValueError("tasks and cpus must be ints of at least 1")
    if type(blocking) is not bool or type(releases) is not bool:
        raise ValueError("blocking_library and releases_gil must be booleans")
    if kind == "cpu":
        tool = "threads" if releases else "processes"
        return {"tool": tool, "workers": min(tasks, cpus)}
    if kind == "mixed":
        return {"tool": "asyncio+processes", "workers": min(tasks, cpus)}
    if tasks <= 10 or blocking:
        return {"tool": "threads", "workers": min(tasks, 32)}
    return {"tool": "asyncio", "workers": 1}''',
    explanation=r'''The rule behind the code is the one in the lecture: ask what the work waits on. Waiting on I/O with a few tasks is simplest with threads, because the GIL is released while blocked. With many waits and an async client, one event loop scales better than thousands of threads, but if the only library blocks you are back to a thread pool. CPU-bound pure Python needs processes, since threads share one GIL; native code that releases the GIL (NumPy) can use threads. Mixed work puts asyncio in front and a process pool behind.''',
    hints=[
        r'''Validate first (`type(x) is int` rejects booleans), then branch on `kind`.''',
        r'''For `"io"` the blocking-library check comes before the many-tasks check.''',
        r'''Worker counts: `min(tasks, cpus)` for CPU work, `min(tasks, 32)` for threads doing I/O, `1` for asyncio.''',
    ],
),
P(
    slug='gil-mini-executor', title='Concurrency: A Small Executor with Futures', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write the object a thread pool hands back: a Future with result, exception, cancel and callbacks, and an executor that runs submitted work in waves of max_workers.',
    related=[
        {'slug': 'lld-job-queue-retries', 'why': 'Queued work with failures.'},
        {'slug': 'lld-micro-batcher', 'why': 'Grouping work into batches.'},
    ],
    statement=r'''Write `CancelledError`, `Future` and `MiniExecutor`. Nothing runs on real threads: the executor runs the work itself when you ask it to, which makes everything deterministic.

`CancelledError` is a subclass of `Exception`.

`MiniExecutor(max_workers)`: `max_workers` is an `int` of at least 1 (not a `bool`), else `ValueError`.

- `submit(fn, *args, **kwargs)` returns a new `Future` and does **not** run `fn` yet. `fn` must be callable (`TypeError`). After `shutdown()`, `submit` raises `RuntimeError`. Futures get ids `0, 1, 2, ...` in submission order (`future.id`).
- `run_pending()` runs every pending, not cancelled future in submission order, in **waves** of at most `max_workers` futures, and returns the waves as a list of lists of future ids, for example `[[0, 1], [2, 3], [4]]`. Running a future stores its return value, or the `Exception` it raised (other exceptions such as `KeyboardInterrupt` are not caught: they propagate and the future stays pending). A future runs at most once.
- `shutdown()` runs what is pending, then closes the executor. The executor is a context manager that calls `shutdown()` on exit; `__enter__` returns the executor.

`Future`:

- `done()` is `True` once it has run or was cancelled; `cancelled()` is `True` only after a successful `cancel()`.
- `cancel()` cancels a future that has not run and returns `True`; it returns `False` if the future already ran (and `True` again if it was already cancelled).
- `result()` returns the value, re-raises the stored exception, raises `CancelledError` if cancelled, and raises `RuntimeError` if it has not finished.
- `exception()` returns the stored exception or `None`; it raises `CancelledError` if cancelled and `RuntimeError` if not finished.
- `add_done_callback(fn)` calls `fn(future)` once when the future finishes (including by cancel), in the order the callbacks were added. If it is already done, call it at once. An error in a callback is swallowed and the other callbacks still run.''',
    starter=r'''class CancelledError(Exception):
    ...


class Future:
    ...


class MiniExecutor:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert issubclass(CancelledError, Exception)
ex = MiniExecutor(2)
log = []
def job(n):
    log.append(n)
    return n * 10
futures = [ex.submit(job, i) for i in range(5)]
assert [f.id for f in futures] == [0, 1, 2, 3, 4] and log == []
assert not any(f.done() for f in futures)
assert raises(RuntimeError, futures[0].result) and raises(RuntimeError, futures[0].exception)
assert ex.run_pending() == [[0, 1], [2, 3], [4]]
assert log == [0, 1, 2, 3, 4] and [f.result() for f in futures] == [0, 10, 20, 30, 40]
assert all(f.done() and not f.cancelled() and f.exception() is None for f in futures)
assert ex.run_pending() == [] and log == [0, 1, 2, 3, 4]
f = ex.submit(job, 9)
assert ex.run_pending() == [[5]] and f.result() == 90
def kw(a, b=1, *, c=2):
    return (a, b, c)
kwf = ex.submit(kw, 1, c=5)
ex.run_pending()
assert kwf.result() == (1, 1, 5)
boom = ValueError("boom")
def fail():
    raise boom
bad = ex.submit(fail)
ok = ex.submit(job, 1)
ex.run_pending()
assert bad.done() and bad.exception() is boom and ok.result() == 10
try:
    bad.result()
except ValueError as error:
    assert error is boom
else:
    raise AssertionError("result must re-raise")
ex = MiniExecutor(3)
log = []
a, b, c, d = (ex.submit(job, i) for i in range(4))
assert b.cancel() is True and b.cancelled() and b.done()
assert ex.run_pending() == [[0, 2, 3]] and log == [0, 2, 3]
assert raises(CancelledError, b.result) and raises(CancelledError, b.exception)
assert a.cancel() is False and not a.cancelled() and a.result() == 0
assert b.cancel() is True
seen = []
ex = MiniExecutor(1)
f = ex.submit(job, 7)
f.add_done_callback(lambda fut: seen.append(("first", fut.id)))
f.add_done_callback(lambda fut: seen.append(("second", fut.result())))
assert seen == []
ex.run_pending()
assert seen == [("first", 0), ("second", 70)]
f.add_done_callback(lambda fut: seen.append("late"))
assert seen[-1] == "late" and len(seen) == 3
g = ex.submit(job, 1)
def broken(fut):
    raise RuntimeError("callback failed")
g.add_done_callback(broken)
g.add_done_callback(lambda fut: seen.append("after broken"))
ex.run_pending()
assert seen[-1] == "after broken" and g.result() == 10
h = ex.submit(job, 2)
h.add_done_callback(lambda fut: seen.append(("cancelled", fut.cancelled())))
h.cancel()
assert seen[-1] == ("cancelled", True)
ex = MiniExecutor(2)
log = []
with ex as same:
    assert same is ex
    late = ex.submit(job, 3)
assert late.result() == 30 and log == [3]
assert raises(RuntimeError, ex.submit, job, 1)
ex2 = MiniExecutor(1)
ex2.submit(job, 4)
ex2.shutdown()
assert raises(RuntimeError, ex2.submit, job, 5)
ex3 = MiniExecutor(1)
def interrupt():
    raise KeyboardInterrupt()
stuck = ex3.submit(interrupt)
assert raises(KeyboardInterrupt, ex3.run_pending) and not stuck.done()
for bad_size in (0, -1, 2.5, "2", None, True):
    assert raises(ValueError, MiniExecutor, bad_size), bad_size
assert raises(TypeError, MiniExecutor(1).submit, 5)
assert raises(TypeError, MiniExecutor(1).submit, "job")''',
    solution=r'''class CancelledError(Exception):
    pass


class Future:
    def __init__(self, ident, fn, args, kwargs):
        self.id = ident
        self._call = (fn, args, kwargs)
        self._state = "pending"
        self._value = None
        self._error = None
        self._callbacks = []

    def done(self):
        return self._state != "pending"

    def cancelled(self):
        return self._state == "cancelled"

    def cancel(self):
        if self._state == "pending":
            self._state = "cancelled"
            self._finish()
        return self._state == "cancelled"

    def _run(self):
        fn, args, kwargs = self._call
        try:
            self._value = fn(*args, **kwargs)
        except Exception as error:
            self._error = error
        self._state = "finished"
        self._finish()

    def _finish(self):
        callbacks, self._callbacks = self._callbacks, []
        for callback in callbacks:
            self._notify(callback)

    def _notify(self, callback):
        try:
            callback(self)
        except Exception:
            pass

    def _check(self):
        if self._state == "pending":
            raise RuntimeError("future has not finished")
        if self._state == "cancelled":
            raise CancelledError("future was cancelled")

    def result(self):
        self._check()
        if self._error is not None:
            raise self._error
        return self._value

    def exception(self):
        self._check()
        return self._error

    def add_done_callback(self, fn):
        if self.done():
            self._notify(fn)
        else:
            self._callbacks.append(fn)


class MiniExecutor:
    def __init__(self, max_workers):
        if type(max_workers) is not int or max_workers < 1:
            raise ValueError("max_workers must be an int of at least 1")
        self.max_workers = max_workers
        self._futures = []
        self._closed = False

    def submit(self, fn, *args, **kwargs):
        if self._closed:
            raise RuntimeError("executor is shut down")
        if not callable(fn):
            raise TypeError("fn must be callable")
        future = Future(len(self._futures), fn, args, kwargs)
        self._futures.append(future)
        return future

    def run_pending(self):
        todo = [f for f in self._futures if f._state == "pending"]
        waves = []
        for start in range(0, len(todo), self.max_workers):
            wave = todo[start:start + self.max_workers]
            for future in wave:
                future._run()
            waves.append([future.id for future in wave])
        return waves

    def shutdown(self):
        self.run_pending()
        self._closed = True

    def __enter__(self):
        return self

    def __exit__(self, kind, value, tb):
        self.shutdown()
        return False''',
    explanation=r'''A `Future` is a small state machine: pending, then finished or cancelled, and it never moves again. `result()` is where the stored error comes back to life, so the failure shows up in the thread that asks, not in the worker. Callbacks run once, in order, and one bad callback must not stop the rest. The executor's waves model the worker limit: with `max_workers=2`, five jobs take three rounds. Only `Exception` is stored; `KeyboardInterrupt` has to stop the program, as in the earlier lessons.''',
    hints=[
        r'''Give `Future` a state (`pending`, `finished`, `cancelled`) and make every method read it.''',
        r'''Run callbacks from one helper that is called both when the future finishes and when `add_done_callback` sees a finished future.''',
        r'''`run_pending` collects the pending futures first, then slices them into waves of `max_workers`.''',
    ],
),
]
