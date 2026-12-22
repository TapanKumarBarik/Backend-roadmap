# LLD 27.12 (Exceptions Done Right): translate low-level errors with "from", collect many failures into one, and retry only what is worth retrying.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-12-exceptions-done-right.py
LECTURE = 'lld/27-python-interview/12-exceptions-done-right/README.md'

PROBLEMS = [
P(
    slug='exc-error-translator', title='Exceptions: Translate Low-Level Errors into Domain Errors', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a decorator that turns chosen low-level exceptions into domain exceptions with raise-from, picks the most specific rule, and leaves everything else alone.',
    related=[
        {'slug': 'python-custom-exceptions-and-retry', 'why': 'A hierarchy of your own exceptions.'},
        {'slug': 'to-int-or-default', 'why': 'Deciding what to catch and what to let through.'},
    ],
    statement=r'''Write `translating(mapping)`, a decorator factory.

`mapping` is a `dict` from low-level exception classes to domain exception classes (both subclasses of `Exception`); anything else raises `TypeError`. The decorator also raises `TypeError` if it is applied to something that is not callable.

The wrapped function behaves like the original (same return value, arguments, `__name__`), except when it raises an `Exception`:

- Look for the **most specific** rule: walk `type(error).__mro__` from the class itself upwards and use the first class that is a key of `mapping`. The order of keys in the dict does not matter.
- Raise `mapping[cls](str(error))` **from the original error**, so `__cause__` is the original exception.
- If no class matches, the original exception propagates **unchanged** (the same object).
- Exceptions that are not `Exception` subclasses (`KeyboardInterrupt`, `SystemExit`) always pass through.

**Example**

```python
@translating({OSError: StorageError, FileNotFoundError: MissingFile})
def read(path): ...
# FileNotFoundError becomes MissingFile (not StorageError); PermissionError becomes StorageError
```''',
    starter=r'''def translating(mapping):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class StorageError(Exception):
    pass
class MissingFile(Exception):
    pass
class BadKey(Exception):
    pass
RULES = {OSError: StorageError, FileNotFoundError: MissingFile, LookupError: BadKey}
@translating(RULES)
def op(exc=None, *, value="ok"):
    """Do something."""
    if exc is not None:
        raise exc
    return value
assert op() == "ok" and op(value=5) == 5
assert op.__name__ == "op" and op.__doc__ == "Do something."
try:
    op(FileNotFoundError("a.txt"))
except MissingFile as error:
    assert str(error) == "a.txt"
    assert type(error.__cause__) is FileNotFoundError
    assert error.__suppress_context__ is True
else:
    raise AssertionError("FileNotFoundError must become MissingFile")
try:
    op(PermissionError("denied"))
except StorageError as error:
    assert str(error) == "denied" and type(error.__cause__) is PermissionError
else:
    raise AssertionError("PermissionError must become StorageError")
try:
    op(KeyError("k"))
except BadKey as error:
    assert type(error.__cause__) is KeyError
else:
    raise AssertionError("KeyError must become BadKey")
try:
    op(IndexError("i"))
except BadKey as error:
    assert type(error.__cause__) is IndexError
else:
    raise AssertionError("IndexError must become BadKey")
other = ValueError("untouched")
try:
    op(other)
except ValueError as error:
    assert error is other and error.__cause__ is None
else:
    raise AssertionError("ValueError must propagate")
assert raises(KeyboardInterrupt, op, KeyboardInterrupt())
assert raises(SystemExit, op, SystemExit(3))
reverse = {FileNotFoundError: MissingFile, OSError: StorageError}
@translating(reverse)
def op2(exc):
    raise exc
assert raises(MissingFile, op2, FileNotFoundError("x")) and raises(StorageError, op2, IsADirectoryError("y"))
@translating({})
def nothing(exc):
    raise exc
assert raises(ValueError, nothing, ValueError("v"))
@translating({ValueError: BadKey})
def sub(exc):
    raise exc
class MyValue(ValueError):
    pass
assert raises(BadKey, sub, MyValue("m"))
domain = StorageError("already domain")
try:
    sub(domain)
except StorageError as error:
    assert error is domain
@translating({ZeroDivisionError: BadKey})
def divide(a, b):
    return a / b
assert divide(6, 3) == 2.0 and raises(BadKey, divide, 1, 0)
assert raises(TypeError, translating, [(OSError, StorageError)])
assert raises(TypeError, translating, None)
assert raises(TypeError, translating, {"OSError": StorageError})
assert raises(TypeError, translating, {OSError: "StorageError"})
assert raises(TypeError, translating, {int: StorageError})
assert raises(TypeError, translating, {KeyboardInterrupt: StorageError})
assert raises(TypeError, translating, {OSError: KeyboardInterrupt})
assert raises(TypeError, translating, {OSError: int})
assert raises(TypeError, translating({OSError: StorageError}), 5)''',
    solution=r'''import functools


def _is_error_class(value):
    return isinstance(value, type) and issubclass(value, Exception)


def translating(mapping):
    if type(mapping) is not dict or not all(_is_error_class(k) and _is_error_class(v) for k, v in mapping.items()):
        raise TypeError("mapping must be a dict from exception classes to exception classes")

    def decorator(fn):
        if not callable(fn):
            raise TypeError("translating decorates a callable")

        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            try:
                return fn(*args, **kwargs)
            except Exception as error:
                for cls in type(error).__mro__:
                    if cls in mapping:
                        raise mapping[cls](str(error)) from error
                raise
        return wrapper
    return decorator''',
    explanation=r'''`raise New(...) from error` keeps the low-level error as `__cause__`, so a log shows both the domain error the caller handles and the real reason. Choosing the rule by walking the MRO makes the most specific class win whatever the order of the dict. The `except Exception` clause is deliberately not `except BaseException`: Ctrl+C and `sys.exit()` must never be turned into a domain error. Errors with no rule are re-raised with a bare `raise`, which keeps the same object and traceback.''',
    hints=[
        r'''Catch `Exception` (not a bare `except`), then look at `type(error).__mro__`.''',
        r'''`raise Domain(str(error)) from error` sets `__cause__`.''',
        r'''A bare `raise` at the end re-raises the original unchanged; use `functools.wraps` on the wrapper.''',
    ],
),
P(
    slug='exc-collect-all-errors', title='Exceptions: Run Everything, Report Every Failure', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Run a list of tasks even when some fail, then raise one AggregateError that lists every failure by position, while Ctrl+C and sys.exit still stop everything at once.',
    related=[
        {'slug': 'python-custom-exceptions-and-retry', 'why': 'Your own exception type that carries data.'},
        {'slug': 'sum-valid-numbers', 'why': 'Keep going past bad items, then report.'},
    ],
    statement=r'''Write `AggregateError` and `run_all(tasks)`.

`run_all` takes an iterable of zero-argument callables.

- If any item is not callable, raise `TypeError` **before running anything**.
- Otherwise run the tasks in order. A task that raises an `Exception` does **not** stop the others.
- If every task succeeded, return the list of their results, in order.
- If some failed, raise `AggregateError` **after all tasks ran**. It is a subclass of `Exception`, has `errors` (a list of `(index, exception)` pairs in order) and a message such as `"2 of 3 tasks failed"`. Its `__cause__` is the **first** error.
- A `BaseException` that is not an `Exception` (`KeyboardInterrupt`, `SystemExit`) is **not** collected: it propagates at once and the remaining tasks do not run.

**Example**

```python
run_all([lambda: 1, lambda: 1 / 0, lambda: 3])
# AggregateError: 1 of 3 tasks failed   (errors == [(1, ZeroDivisionError(...))])
```''',
    starter=r'''class AggregateError(Exception):
    ...


def run_all(tasks):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert run_all([]) == []
assert run_all([lambda: 1, lambda: "two", lambda: None]) == [1, "two", None]
assert run_all(iter([lambda: 5])) == [5]
ran = []
def ok(name):
    def task():
        ran.append(name)
        return name
    return task
def bad(name, error):
    def task():
        ran.append(name)
        raise error
    return task
first, second = ZeroDivisionError("z"), KeyError("k")
try:
    run_all([ok("a"), bad("b", first), ok("c"), bad("d", second)])
except AggregateError as error:
    assert isinstance(error, Exception)
    assert error.errors == [(1, first), (3, second)]
    assert error.errors[0][1] is first
    assert str(error) == "2 of 4 tasks failed"
    assert error.__cause__ is first
else:
    raise AssertionError("failures must be reported")
assert ran == ["a", "b", "c", "d"]
try:
    run_all([bad("only", ValueError("v"))])
except AggregateError as error:
    assert str(error) == "1 of 1 tasks failed" and len(error.errors) == 1 and error.errors[0][0] == 0
else:
    raise AssertionError("one failure is still reported")
ran.clear()
try:
    run_all([ok("a"), bad("stop", KeyboardInterrupt()), ok("never")])
except KeyboardInterrupt:
    pass
else:
    raise AssertionError("Ctrl+C must stop the run")
assert ran == ["a", "stop"]
ran.clear()
assert raises(SystemExit, run_all, [bad("exit", SystemExit(1)), ok("never")]) and ran == ["exit"]
ran.clear()
assert raises(TypeError, run_all, [ok("a"), 5]) and ran == []
assert raises(TypeError, run_all, [None])
assert raises(TypeError, run_all, 5)
assert issubclass(AggregateError, Exception)''',
    solution=r'''class AggregateError(Exception):
    def __init__(self, errors, total):
        super().__init__(f"{len(errors)} of {total} tasks failed")
        self.errors = errors


def run_all(tasks):
    tasks = list(tasks)
    if not all(callable(task) for task in tasks):
        raise TypeError("every task must be callable")
    results = []
    errors = []
    for index, task in enumerate(tasks):
        try:
            results.append(task())
        except Exception as error:
            errors.append((index, error))
    if errors:
        raise AggregateError(errors, len(tasks)) from errors[0][1]
    return results''',
    explanation=r'''One failing task should not hide the others, so each `Exception` is stored with its position and the loop goes on. The error is raised once, at the end, and carries all of them. `except Exception` leaves `KeyboardInterrupt` and `SystemExit` alone on purpose: those mean "stop now", not "this task failed". Checking every task up front means a typo in the list does not leave half the work done. Python 3.11 has `ExceptionGroup` for the same job.''',
    hints=[
        r'''Convert `tasks` to a list first, so you can check all of them and count them.''',
        r'''Catch `Exception` inside the loop, store `(index, error)` and continue.''',
        r'''After the loop, `raise AggregateError(...) from errors[0][1]` when `errors` is not empty.''',
    ],
),
P(
    slug='exc-retry-with-backoff', title='Exceptions: Retry Only What Is Worth Retrying', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Retry a flaky call with doubling waits, give up with a clear error that keeps the cause, let non-retryable errors through at once, and always report how many attempts were used.',
    related=[
        {'slug': 'python-custom-exceptions-and-retry', 'why': 'Classifying which errors to retry.'},
        {'slug': 'lld-job-queue-retries', 'why': 'Retries in a queue.'},
    ],
    statement=r'''Write `GaveUp` and `call_with_retry(fn, attempts, retry_on, delay, sleep, on_done=None)`.

- `attempts` is an `int` of at least 1 (a `bool` is not accepted) and `retry_on` is a **tuple** of exception classes; otherwise `ValueError`. `delay` is a number that is not negative, otherwise `ValueError`. `sleep` is a function taking seconds (the tests pass a recorder, so nothing really sleeps).
- Call `fn()`. If it returns, return its value.
- If it raises an exception that is an instance of one of `retry_on` and attempts are left, call `sleep(...)` and try again. The wait before retry number `k` (1, 2, 3, ...) is `delay * 2 ** (k - 1)`.
- An exception that is **not** in `retry_on` propagates immediately, unchanged, with no sleep.
- If the last attempt fails with a retryable error, raise `GaveUp("gave up after N attempts")` **from** that last error, where `N` is `attempts`. No sleep happens after the last attempt. `GaveUp` is a subclass of `Exception`.
- If `on_done` is given, call `on_done(used)` **exactly once** when the call ends, however it ends (success, give up or an immediate error), where `used` is the number of times `fn` was called.

**Example**

```python
waits = []
call_with_retry(flaky, 3, (OSError,), 0.5, waits.append)   # waits == [0.5, 1.0] if the first two calls fail
```''',
    starter=r'''class GaveUp(Exception):
    ...


def call_with_retry(fn, attempts, retry_on, delay, sleep, on_done=None):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def flaky(failures, error=OSError):
    state = {"calls": 0}
    def fn():
        state["calls"] += 1
        if state["calls"] <= failures:
            raise error("fail " + str(state["calls"]))
        return "done " + str(state["calls"])
    fn.state = state
    return fn
waits, done = [], []
f = flaky(0)
assert call_with_retry(f, 3, (OSError,), 0.5, waits.append, done.append) == "done 1"
assert waits == [] and done == [1] and f.state["calls"] == 1
waits, done = [], []
f = flaky(2)
assert call_with_retry(f, 4, (OSError,), 0.5, waits.append, done.append) == "done 3"
assert waits == [0.5, 1.0] and done == [3]
waits, done = [], []
f = flaky(3)
assert call_with_retry(f, 4, (OSError,), 0.25, waits.append, done.append) == "done 4"
assert waits == [0.25, 0.5, 1.0] and done == [4]
waits, done = [], []
f = flaky(10)
try:
    call_with_retry(f, 3, (OSError,), 0.5, waits.append, done.append)
except GaveUp as error:
    assert str(error) == "gave up after 3 attempts" and isinstance(error, Exception)
    assert type(error.__cause__) is OSError and str(error.__cause__) == "fail 3"
else:
    raise AssertionError("must give up")
assert f.state["calls"] == 3 and waits == [0.5, 1.0] and done == [3]
waits, done = [], []
f = flaky(5, error=ValueError)
try:
    call_with_retry(f, 5, (OSError,), 0.5, waits.append, done.append)
except ValueError as error:
    assert str(error) == "fail 1"
else:
    raise AssertionError("a non-retryable error must propagate")
assert f.state["calls"] == 1 and waits == [] and done == [1]
waits = []
f = flaky(1, error=ConnectionResetError)
assert call_with_retry(f, 2, (OSError, TimeoutError), 1, waits.append) == "done 2" and waits == [1]
waits, done = [], []
f = flaky(3)
assert raises(GaveUp, call_with_retry, f, 1, (OSError,), 0.5, waits.append, done.append)
assert f.state["calls"] == 1 and waits == [] and done == [1]
def stubborn():
    raise KeyboardInterrupt()
done = []
try:
    call_with_retry(stubborn, 3, (OSError,), 0.5, [].append, done.append)
except KeyboardInterrupt:
    pass
assert done == [1]
for bad in (0, -1, 1.5, "3", None, True):
    assert raises(ValueError, call_with_retry, flaky(0), bad, (OSError,), 0.5, [].append), bad
for bad in ([OSError], OSError, None, "OSError"):
    assert raises(ValueError, call_with_retry, flaky(0), 2, bad, 0.5, [].append), bad
for bad in (-0.5, None, "1", True):
    assert raises(ValueError, call_with_retry, flaky(0), 2, (OSError,), bad, [].append), bad
waits = []
assert call_with_retry(flaky(1), 2, (OSError,), 0, waits.append) == "done 2" and waits == [0]''',
    solution=r'''class GaveUp(Exception):
    pass


def call_with_retry(fn, attempts, retry_on, delay, sleep, on_done=None):
    if type(attempts) is not int or attempts < 1:
        raise ValueError("attempts must be an int of at least 1")
    if type(retry_on) is not tuple:
        raise ValueError("retry_on must be a tuple of exception classes")
    if isinstance(delay, bool) or not isinstance(delay, (int, float)) or delay < 0:
        raise ValueError("delay must not be negative")
    used = 0
    try:
        while True:
            used += 1
            try:
                return fn()
            except retry_on as error:
                if used >= attempts:
                    raise GaveUp(f"gave up after {attempts} attempts") from error
            sleep(delay * 2 ** (used - 1))
    finally:
        if on_done is not None:
            on_done(used)''',
    explanation=r'''Three decisions are the whole exercise. First, `except retry_on` catches only the errors named by the caller, so a `ValueError` (a bug) is never retried. Second, giving up raises a new error with `from`, so the last real failure stays visible as `__cause__`. Third, `finally` makes the `on_done` report run exactly once on every path, including the immediate error. The wait is computed from the number of attempts already used, and nothing sleeps after the last attempt, which would only delay the failure.''',
    hints=[
        r'''Use `except retry_on as error:` with the tuple itself.''',
        r'''Put the loop inside `try:` and the `on_done` call in `finally:`.''',
        r'''Sleep only when another attempt is coming; the wait is `delay * 2 ** (used - 1)`.''',
    ],
),
]
