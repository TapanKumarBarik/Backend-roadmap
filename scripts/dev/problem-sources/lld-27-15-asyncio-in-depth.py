# LLD 27.15 (asyncio in Depth): a hand-written event loop with virtual time, a bounded fan-out with a timeout, and tasks that can be cancelled. Generators stand in for coroutines; nothing sleeps and nothing runs in parallel.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-15-asyncio-in-depth.py
LECTURE = 'lld/27-python-interview/15-asyncio-in-depth/README.md'

PROBLEMS = [
P(
    slug='aio-virtual-time-loop', title='asyncio: Write the Event Loop with a Virtual Clock', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Run generator tasks that sleep, in one thread, on a clock you control: concurrent sleeps overlap, sleeps inside one task add up, and ties go to whoever waited first.',
    related=[
        {'slug': 'lld-cooperative-event-loop', 'why': 'The same idea, built another way.'},
        {'slug': 'lld-task-scheduler', 'why': 'Work ordered by time.'},
    ],
    statement=r'''`await asyncio.sleep(d)` lets the event loop run something else for `d` seconds. Build that loop with generators and a **virtual clock**, so nothing really sleeps.

Write `run_all(tasks)`. `tasks` is a list of `(name, make)` pairs; `make()` returns a generator. Names must be unique, else `ValueError`.

- A task runs until it `yield`s `("sleep", d)`, where `d` is a number that is not negative and not a `bool`; any other yielded value raises `ValueError`. The loop then wakes the task at `now + d` and runs others meanwhile.
- All tasks start at time `0`, in list order. The loop always runs the task with the **earliest wake time**; tasks with the same wake time run in the order they went to sleep (first to sleep, first to wake). `("sleep", 0)` gives other ready tasks a turn.
- A task ends when its generator returns (the `return` value is its result) or raises an `Exception`; an error ends only that task, the others go on.
- Return a dict: `"results"` (`{name: return value}` for tasks that returned), `"errors"` (`{name: exception}` for tasks that raised), `"finished"` (a list of `(name, time)` in the order tasks ended, failed ones included) and `"now"` (the clock when the last task ended, `0` if there were no tasks).

**Example**

```python
def job(delay):
    yield ("sleep", delay)
    return delay
run_all([("a", lambda: job(3)), ("b", lambda: job(1))])["now"]   # 3, not 4: the sleeps overlap
```''',
    starter=r'''def run_all(tasks):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def job(delay, value=None):
    yield ("sleep", delay)
    return delay if value is None else value
out = run_all([("a", lambda: job(3)), ("b", lambda: job(1)), ("c", lambda: job(2))])
assert out["results"] == {"a": 3, "b": 1, "c": 2} and out["errors"] == {}
assert out["finished"] == [("b", 1), ("c", 2), ("a", 3)] and out["now"] == 3
def chain():
    yield ("sleep", 1)
    yield ("sleep", 2)
    yield ("sleep", 0.5)
    return "chained"
out = run_all([("x", chain), ("y", lambda: job(2))])
assert out["finished"] == [("y", 2), ("x", 3.5)] and out["now"] == 3.5 and out["results"]["x"] == "chained"
out = run_all([("p", lambda: job(1)), ("q", lambda: job(1)), ("r", lambda: job(1))])
assert [name for name, _ in out["finished"]] == ["p", "q", "r"] and out["now"] == 1
out = run_all([("slow", lambda: job(2)), ("first", lambda: job(1)), ("second", lambda: job(1))])
assert [name for name, _ in out["finished"]] == ["first", "second", "slow"]
log = []
def talker(name, count):
    for i in range(count):
        log.append(name + str(i))
        yield ("sleep", 0)
    return name
out = run_all([("a", lambda: talker("a", 2)), ("b", lambda: talker("b", 2))])
assert log == ["a0", "b0", "a1", "b1"] and out["now"] == 0 and out["results"] == {"a": "a", "b": "b"}
log = []
def sleeper(name, first, second):
    log.append(name + " start")
    yield ("sleep", first)
    log.append(name + " middle")
    yield ("sleep", second)
    log.append(name + " end")
run_all([("a", lambda: sleeper("a", 2, 1)), ("b", lambda: sleeper("b", 1, 1)), ("c", lambda: sleeper("c", 1, 2))])
assert log == ["a start", "b start", "c start", "b middle", "c middle", "a middle", "b end", "c end", "a end"]
def failing():
    yield ("sleep", 1)
    raise KeyError("lost")
boom = ValueError("boom")
def failing_now():
    raise boom
    yield
out = run_all([("ok", lambda: job(2)), ("bad", failing), ("early", failing_now)])
assert out["results"] == {"ok": 2} and set(out["errors"]) == {"bad", "early"}
assert out["errors"]["early"] is boom and type(out["errors"]["bad"]) is KeyError
assert out["finished"] == [("early", 0), ("bad", 1), ("ok", 2)] and out["now"] == 2
def instant():
    return "now"
    yield
assert run_all([("i", instant)]) == {"results": {"i": "now"}, "errors": {}, "finished": [("i", 0)], "now": 0}
assert run_all([]) == {"results": {}, "errors": {}, "finished": [], "now": 0}
def bad_yield(value):
    def make():
        yield value
    return make
for value in (5, None, ("wait", 1), ("sleep",), ("sleep", -1), ("sleep", "1"), ("sleep", True), ("sleep", None)):
    assert raises(ValueError, run_all, [("t", bad_yield(value))]), value
assert raises(ValueError, run_all, [("t", instant), ("t", instant)])''',
    solution=r'''import heapq


def run_all(tasks):
    names = [name for name, _ in tasks]
    if len(set(names)) != len(names):
        raise ValueError("task names must be unique")
    gens = {name: make() for name, make in tasks}
    results, errors, finished = {}, {}, []
    queue = []
    seq = 0
    for name in names:
        heapq.heappush(queue, (0, seq, name))
        seq += 1
    now = 0
    while queue:
        now, _, name = heapq.heappop(queue)
        try:
            op = next(gens[name])
        except StopIteration as stop:
            results[name] = stop.value
            finished.append((name, now))
            continue
        except Exception as error:
            errors[name] = error
            finished.append((name, now))
            continue
        if type(op) is not tuple or len(op) != 2 or op[0] != "sleep" or isinstance(op[1], bool) or not isinstance(op[1], (int, float)) or op[1] < 0:
            raise ValueError("a task may only yield ('sleep', seconds)")
        heapq.heappush(queue, (now + op[1], seq, name))
        seq += 1
    return {"results": results, "errors": errors, "finished": finished, "now": now}''',
    explanation=r'''An event loop is a priority queue of "who wakes when" plus a loop that resumes one generator at a time. That is why a sleeping task costs nothing: it is just an entry in the heap. Three sleeps of 3, 1 and 2 take 3 seconds in total because the loop keeps all of them in the queue at once. The sequence number makes ties fair and the run reproducible. A task that raises only ends itself, as in `asyncio.gather(..., return_exceptions=True)`. Because there is one thread and a task only gives up control at `yield`, a task that never yields blocks every other one, which is the lecture's warning about blocking calls.''',
    hints=[
        r'''Use `heapq` with entries `(wake_time, sequence_number, name)`; the sequence number breaks ties.''',
        r'''Resume with `next(gen)`: a `yield` gives you the request, `StopIteration.value` is the result.''',
        r'''Every task starts with wake time 0, in list order.''',
    ],
),
P(
    slug='aio-bounded-fanout', title='asyncio: Bounded Fan-Out with a Timeout', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Simulate a Semaphore(limit) around many calls under one overall timeout: at most limit run at once, and when time runs out the running ones time out and the waiting ones are cancelled.',
    related=[
        {'slug': 'lld-micro-batcher', 'why': 'Working through a queue in groups.'},
        {'slug': 'lld-job-queue-retries', 'why': 'Jobs with outcomes and failures.'},
    ],
    statement=r'''Fanning out 100 calls with `asyncio.Semaphore(limit)` and `asyncio.wait_for(..., timeout)` is a favourite question. Simulate it with a virtual clock.

Write `fan_out(jobs, limit, timeout)`.

- `jobs` is a list of `(name, duration, outcome)`: `name` a unique string, `duration` a number that is not negative (not a `bool`), `outcome` either `("ok", value)` or `("error", message)`. Anything else raises `ValueError`.
- `limit` is an `int` of at least 1 (not a `bool`): at most `limit` jobs run at the same time. `timeout` is `None` (no limit) or a number greater than 0 (not a `bool`). Otherwise `ValueError`.
- At time 0 the first `limit` jobs start, in list order. Whenever a running job finishes, the next job in the list starts **at that moment**. If several jobs finish at the same time, they are handled in list order.
- A job that is running or waiting when the clock reaches `timeout` is cut off. A job whose end time is **at most** `timeout` counts as finished. A job that starts exactly at `timeout` has started: it times out unless its duration is 0.
- Return `{"outcomes": ..., "elapsed": ...}`. `outcomes` maps each name to `("ok", value)`, `("error", message)`, `("timeout",)` for a job that had started but did not finish, or `("cancelled",)` for a job that never started. `elapsed` is the time the last job finished, or `timeout` if anything was cut off (`0` with no jobs).

**Example**

```python
fan_out([("a", 2, ("ok", 1)), ("b", 2, ("ok", 2)), ("c", 2, ("ok", 3))], 2, None)["elapsed"]   # 4: c waits for a slot
```''',
    starter=r'''def fan_out(jobs, limit, timeout):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def ok(v):
    return ("ok", v)
assert fan_out([], 3, None) == {"outcomes": {}, "elapsed": 0}
jobs = [("a", 2, ok(1)), ("b", 2, ok(2)), ("c", 2, ok(3))]
assert fan_out(jobs, 2, None) == {"outcomes": {"a": ok(1), "b": ok(2), "c": ok(3)}, "elapsed": 4}
assert fan_out(jobs, 3, None)["elapsed"] == 2
assert fan_out(jobs, 1, None)["elapsed"] == 6
assert fan_out(jobs, 10, None)["elapsed"] == 2
mixed = [("a", 3, ok("A")), ("b", 1, ok("B")), ("c", 1, ("error", "bad c")), ("d", 4, ok("D"))]
assert fan_out(mixed, 2, None) == {"outcomes": {"a": ok("A"), "b": ok("B"), "c": ("error", "bad c"), "d": ok("D")}, "elapsed": 6}
assert fan_out(mixed, 2, 4)["outcomes"] == {"a": ok("A"), "b": ok("B"), "c": ("error", "bad c"), "d": ("timeout",)}
assert fan_out(mixed, 2, 4)["elapsed"] == 4
assert fan_out(mixed, 2, 6)["elapsed"] == 6 and fan_out(mixed, 2, 6)["outcomes"]["d"] == ok("D")
assert fan_out(mixed, 2, 5.5)["outcomes"]["d"] == ("timeout",)
late = [("a", 5, ok(1)), ("b", 5, ok(2)), ("c", 1, ok(3)), ("d", 1, ok(4))]
out = fan_out(late, 2, 3)
assert out == {"outcomes": {"a": ("timeout",), "b": ("timeout",), "c": ("cancelled",), "d": ("cancelled",)}, "elapsed": 3}
tie = [("a", 2, ok(1)), ("b", 2, ok(2)), ("c", 1, ok(3)), ("d", 1, ok(4))]
out = fan_out(tie, 2, None)
assert out["elapsed"] == 3 and out["outcomes"]["c"] == ok(3)
assert fan_out(tie, 2, 3)["outcomes"] == {"a": ok(1), "b": ok(2), "c": ok(3), "d": ok(4)}
assert fan_out(tie, 2, 2.5)["outcomes"] == {"a": ok(1), "b": ok(2), "c": ("timeout",), "d": ("timeout",)}
exact = [("a", 2, ok(1))]
assert fan_out(exact, 1, 2) == {"outcomes": {"a": ok(1)}, "elapsed": 2}
assert fan_out(exact, 1, 1.5) == {"outcomes": {"a": ("timeout",)}, "elapsed": 1.5}
zero = [("a", 0, ok(1)), ("b", 0, ok(2)), ("c", 0, ok(3))]
assert fan_out(zero, 1, 1) == {"outcomes": {"a": ok(1), "b": ok(2), "c": ok(3)}, "elapsed": 0}
chain = [("a", 1, ok(1)), ("b", 1, ok(2)), ("c", 1, ok(3)), ("d", 1, ok(4))]
assert fan_out(chain, 1, 2.5)["outcomes"] == {"a": ok(1), "b": ok(2), "c": ("timeout",), "d": ("cancelled",)}
assert fan_out(chain, 1, 3)["outcomes"] == {"a": ok(1), "b": ok(2), "c": ok(3), "d": ("timeout",)}
errs = [("e1", 1, ("error", "x")), ("e2", 1, ("error", "y"))]
assert fan_out(errs, 2, None) == {"outcomes": {"e1": ("error", "x"), "e2": ("error", "y")}, "elapsed": 1}
assert raises(ValueError, fan_out, [("a", 1, ok(1)), ("a", 1, ok(2))], 1, None)
for bad in (("a", -1, ok(1)), ("a", "1", ok(1)), ("a", True, ok(1)), (5, 1, ok(1)), ("a", 1, "ok"), ("a", 1, ("done", 1)), ("a", 1, ("ok",)), ("a", 1), ("a", 1, ("ok", 1), 4), "abc", ["a", 1, ok(1)]):
    assert raises(ValueError, fan_out, [bad], 1, None), bad
for bad in (0, -1, 1.5, "2", None, True):
    assert raises(ValueError, fan_out, [("a", 1, ok(1))], bad, None), bad
for bad in (0, -1, "3", True):
    assert raises(ValueError, fan_out, [("a", 1, ok(1))], 1, bad), bad
assert raises(ValueError, fan_out, None, 1, None)''',
    solution=r'''from collections import deque


def _number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def fan_out(jobs, limit, timeout):
    if type(jobs) is not list:
        raise ValueError("jobs must be a list")
    seen = set()
    for job in jobs:
        if type(job) is not tuple or len(job) != 3:
            raise ValueError("a job is (name, duration, outcome)")
        name, duration, outcome = job
        if type(name) is not str or name in seen or not _number(duration) or duration < 0:
            raise ValueError("bad name or duration")
        if type(outcome) is not tuple or len(outcome) != 2 or outcome[0] not in ("ok", "error"):
            raise ValueError("bad outcome")
        seen.add(name)
    if type(limit) is not int or limit < 1:
        raise ValueError("limit must be an int of at least 1")
    if timeout is not None and (not _number(timeout) or timeout <= 0):
        raise ValueError("timeout must be None or greater than 0")
    deadline = float("inf") if timeout is None else timeout
    waiting = deque(range(len(jobs)))
    running = []
    outcomes = {}
    last = 0

    def start(now):
        while waiting and len(running) < limit:
            index = waiting.popleft()
            running.append((now + jobs[index][1], index))

    start(0)
    while running:
        running.sort()
        end, index = running[0]
        if end > deadline:
            break
        running.pop(0)
        outcomes[jobs[index][0]] = jobs[index][2]
        last = end
        start(end)
    cut = bool(running or waiting)
    for end, index in running:
        outcomes[jobs[index][0]] = ("timeout",)
    for index in waiting:
        outcomes[jobs[index][0]] = ("cancelled",)
    ordered = {name: outcomes[name] for name, _, _ in jobs}
    return {"outcomes": ordered, "elapsed": deadline if cut else last}''',
    explanation=r'''The semaphore is the `limit` check in `start`: a job begins only when fewer than `limit` are running, and a finishing job hands its slot to the next one at the same instant. The timeout wraps the whole group, as `wait_for(gather(...), timeout)` does: when it fires, running calls are cancelled (reported as timeouts) and calls that never got a slot are cancelled before they started. Notice what the simulation shows: with limit 2 and three 2-second jobs the elapsed time is 4, not 2, because the third waits for a slot.''',
    hints=[
        r'''Keep a queue of jobs not yet started and a list of `(end_time, index)` for running ones.''',
        r'''Process the running job with the smallest `(end, index)`; stop when its end is after the deadline.''',
        r'''After the loop, whatever is still running timed out and whatever is still queued was cancelled.''',
    ],
),
P(
    slug='aio-task-cancellation', title='asyncio: A Task You Can Cancel', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Wrap a generator in a Task that you step by hand, deliver CancelledError at its current await, and get the three subtle outcomes right: cleaned up, swallowed, or still finishing.',
    related=[
        {'slug': 'lld-cooperative-event-loop', 'why': 'A loop that steps tasks like this one.'},
        {'slug': 'lld-job-queue-retries', 'why': 'Jobs that finish, fail or are dropped.'},
    ],
    statement=r'''`task.cancel()` throws `asyncio.CancelledError` into a coroutine at the point where it is waiting. Write that with generators.

Write `CancelledError` (a subclass of **`BaseException`**, as in asyncio, so `except Exception` does not catch it) and `Task(gen)`. `gen` must be a generator, else `TypeError`.

- `task.state` is one of `"pending"` (never stepped), `"running"`, `"done"`, `"cancelled"`, `"failed"`. `done()` is `True` for the last three; `cancelled()` is `True` only for `"cancelled"`.
- `step()` resumes the generator with `next` until its next `yield` and returns `True` if the task is still unfinished afterwards. When the generator returns, the task is `"done"` and keeps the return value. When it raises an `Exception`, the task is `"failed"` and keeps the error. Stepping a finished task raises `RuntimeError`.
- `cancel()` returns `False` if the task is already finished. Otherwise it returns `True` and:
  - a task that was **never stepped** is closed without running any of its code and becomes `"cancelled"`;
  - otherwise `CancelledError()` is **thrown into the generator** at its current `yield`, and the result decides the state: the generator lets it out (even after `finally` blocks ran): `"cancelled"`; the generator **catches it and returns**: the task is `"done"` with that return value (the cancellation was swallowed); the generator catches it and **yields again** (it is cleaning up): the task is still `"running"` and the next `step()` continues the cleanup; it raises another `Exception`: `"failed"`.
- `result()` returns the value of a `"done"` task, re-raises the error of a `"failed"` one, raises `CancelledError` for a `"cancelled"` one and `RuntimeError` if not finished.''',
    starter=r'''class CancelledError(BaseException):
    ...


class Task:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert issubclass(CancelledError, BaseException) and not issubclass(CancelledError, Exception)
log = []
def worker():
    log.append("start")
    try:
        yield
        log.append("middle")
        yield
        log.append("end")
        return "value"
    finally:
        log.append("cleanup")
t = Task(worker())
assert t.state == "pending" and not t.done() and not t.cancelled()
assert t.step() is True and t.state == "running" and log == ["start"]
assert t.step() is True and log == ["start", "middle"]
assert t.step() is False and t.state == "done" and t.done() and t.result() == "value"
assert log == ["start", "middle", "end", "cleanup"]
assert raises(RuntimeError, t.step) and t.cancel() is False
log.clear()
t = Task(worker())
t.step()
assert t.cancel() is True and t.state == "cancelled" and t.cancelled() and t.done()
assert log == ["start", "cleanup"]
assert raises(CancelledError, t.result)
assert raises(RuntimeError, t.step) and t.cancel() is False
log.clear()
t = Task(worker())
assert t.cancel() is True and t.state == "cancelled" and log == []
assert raises(CancelledError, t.result)
def swallows():
    try:
        yield
    except CancelledError:
        log.append("ignored cancel")
        return "survived"
log.clear()
t = Task(swallows())
t.step()
assert t.cancel() is True and t.state == "done" and not t.cancelled() and t.result() == "survived"
def catches_exception_only():
    try:
        yield
    except Exception:
        log.append("wrong handler")
        return "caught"
t = Task(catches_exception_only())
t.step()
t.cancel()
assert t.state == "cancelled" and "wrong handler" not in log
def slow_cleanup():
    try:
        yield
    except CancelledError:
        log.append("cleanup begins")
        yield
        log.append("cleanup ends")
        raise
t = Task(slow_cleanup())
t.step()
assert t.cancel() is True and t.state == "running" and not t.done() and not t.cancelled()
assert raises(RuntimeError, t.result)
assert t.step() is False and t.state == "cancelled" and t.cancelled()
assert log[-2:] == ["cleanup begins", "cleanup ends"]
def replaces():
    try:
        yield
    except CancelledError:
        raise ValueError("cleanup failed")
t = Task(replaces())
t.step()
assert t.cancel() is True and t.state == "failed" and not t.cancelled()
assert raises(ValueError, t.result)
boom = RuntimeError("boom")
def fails():
    yield
    raise boom
t = Task(fails())
assert t.step() is True
assert t.step() is False and t.state == "failed" and t.done()
try:
    t.result()
except RuntimeError as error:
    assert error is boom
def quick():
    return 5
    yield
t = Task(quick())
assert t.step() is False and t.state == "done" and t.result() == 5
t = Task(worker())
assert raises(RuntimeError, t.result)
t.step()
assert raises(RuntimeError, t.result)
assert raises(TypeError, Task, worker)
assert raises(TypeError, Task, [1, 2])
assert raises(TypeError, Task, None)
assert raises(TypeError, Task, iter([1, 2]))''',
    solution=r'''import inspect


class CancelledError(BaseException):
    pass


class Task:
    def __init__(self, gen):
        if not inspect.isgenerator(gen):
            raise TypeError("a Task needs a generator")
        self._gen = gen
        self.state = "pending"
        self._value = None
        self._error = None

    def done(self):
        return self.state in ("done", "cancelled", "failed")

    def cancelled(self):
        return self.state == "cancelled"

    def _advance(self, resume, *args):
        try:
            resume(*args)
        except StopIteration as stop:
            self._value = stop.value
            self.state = "done"
        except CancelledError:
            self.state = "cancelled"
        except Exception as error:
            self._error = error
            self.state = "failed"
        else:
            self.state = "running"

    def step(self):
        if self.done():
            raise RuntimeError("task already finished")
        self._advance(next, self._gen)
        return not self.done()

    def cancel(self):
        if self.done():
            return False
        if self.state == "pending":
            self._gen.close()
            self.state = "cancelled"
            return True
        self._advance(self._gen.throw, CancelledError())
        return True

    def result(self):
        if self.state == "done":
            return self._value
        if self.state == "failed":
            raise self._error
        if self.state == "cancelled":
            raise CancelledError()
        raise RuntimeError("task has not finished")''',
    explanation=r'''Cancellation is an exception delivered at the `await`. That has three consequences, all visible here. `finally` blocks run, so cleanup happens. A coroutine that catches `CancelledError` and returns has swallowed the cancellation: the task ends as "done", which is why you should re-raise it. And a coroutine may `await` during cleanup, so `cancel()` is a request, not an instant stop. `CancelledError` derives from `BaseException` so that the common `except Exception:` handler does not accidentally swallow it. A task that was never started has no code to unwind, so it is simply closed.''',
    hints=[
        r'''One helper that calls either `next(gen)` or `gen.throw(...)` and turns the outcome into a state is enough for both `step` and `cancel`.''',
        r'''`StopIteration` means returned (done), `CancelledError` means cancelled, another `Exception` means failed, no exception means still running.''',
        r'''For a task in the `"pending"` state call `gen.close()` instead of throwing.''',
    ],
),
]
