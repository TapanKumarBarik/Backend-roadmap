# LLD 27.11 (Context Managers and with): a transaction that rolls back, an ExitStack that unwinds in reverse, and @contextmanager written from scratch.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-27-11-context-managers.py
LECTURE = 'lld/27-python-interview/11-context-managers/README.md'

PROBLEMS = [
P(
    slug='cm-transaction-rollback', title='Context Manager: A Transaction That Rolls Back', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a context manager over a dict that keeps changes on success, restores the old contents on any exception, and lets the exception continue unless you named it.',
    related=[
        {'slug': 'python-context-manager-pool', 'why': 'The same enter and exit contract around a borrowed resource.'},
        {'slug': 'lld-object-pool', 'why': 'Release in a finally block is the same promise.'},
    ],
    statement=r'''Write `Transaction(store, swallow=())`, a context manager around a dict.

- `store` must be a `dict`, else `TypeError`. `swallow` must be a tuple of exception **classes** (subclasses of `Exception`), else `TypeError`.
- `__enter__` takes a **deep copy** of the store as a snapshot and returns **the store itself** (the same object, not a copy).
- Leaving the block normally keeps every change (a commit).
- Leaving it with an exception **restores the store in place** to the snapshot (the same dict object, the same keys and values, nested lists and dicts as they were) and counts a rollback.
- The exception then **propagates**, unless it is an instance of one of the classes in `swallow`: then `__exit__` returns `True` and the `with` statement ends quietly.
- `commits` and `rollbacks` are counters of how many blocks ended each way.
- Entering a transaction that is already open raises `RuntimeError`. The open transaction is not damaged by the failed attempt. After a block ends, the same object can be entered again.

**Example**

```python
db = {"a": [1]}
try:
    with Transaction(db) as d:
        d["a"].append(2)
        d["b"] = 3
        raise ValueError("boom")
except ValueError:
    pass
db        # {'a': [1]}
```''',
    starter=r'''class Transaction:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

db = {"a": 1}
tx = Transaction(db)
with tx as d:
    assert d is db
    d["a"] = 2
    d["b"] = [1]
assert db == {"a": 2, "b": [1]} and tx.commits == 1 and tx.rollbacks == 0
db = {"a": [1], "n": {"x": 1}, "k": 5}
tx = Transaction(db)
try:
    with tx as d:
        d["a"].append(2)
        d["n"]["y"] = 2
        d["z"] = 9
        del d["k"]
        raise ValueError("boom")
except ValueError as error:
    assert str(error) == "boom"
else:
    raise AssertionError("the exception must propagate")
assert db == {"a": [1], "n": {"x": 1}, "k": 5} and list(db) == ["a", "n", "k"]
assert tx.commits == 0 and tx.rollbacks == 1
keep = db
with tx as d:
    d["a"] = "after"
assert keep is db and db["a"] == "after" and tx.commits == 1 and tx.rollbacks == 1
db = {"a": 1}
tx = Transaction(db, swallow=(KeyError,))
with tx as d:
    d["a"] = 2
    d["missing"]
assert db == {"a": 1} and tx.rollbacks == 1
class MyKey(KeyError):
    pass
with tx as d:
    d["a"] = 3
    raise MyKey("sub")
assert db == {"a": 1} and tx.rollbacks == 2
try:
    with tx as d:
        d["a"] = 4
        raise ValueError("not swallowed")
except ValueError:
    pass
assert db == {"a": 1} and tx.rollbacks == 3 and tx.commits == 0
try:
    with Transaction({}, swallow=(KeyError,)) as d:
        raise KeyboardInterrupt()
except KeyboardInterrupt:
    pass
db = {"a": 1}
tx = Transaction(db)
try:
    with tx as d:
        d["a"] = 2
        with tx:
            raise AssertionError("inner enter must fail")
except RuntimeError:
    pass
assert db == {"a": 1} and tx.rollbacks == 1
with tx as d:
    d["a"] = 5
assert db == {"a": 5} and tx.commits == 1
assert raises(TypeError, Transaction, [])
assert raises(TypeError, Transaction, None)
assert raises(TypeError, Transaction, {}, KeyError)
assert raises(TypeError, Transaction, {}, [KeyError])
assert raises(TypeError, Transaction, {}, ("KeyError",))
assert raises(TypeError, Transaction, {}, (int,))
assert raises(TypeError, Transaction, {}, (KeyError, 5))''',
    solution=r'''import copy


class Transaction:
    def __init__(self, store, swallow=()):
        if type(store) is not dict:
            raise TypeError("store must be a dict")
        if type(swallow) is not tuple or not all(isinstance(c, type) and issubclass(c, Exception) for c in swallow):
            raise TypeError("swallow must be a tuple of exception classes")
        self.store = store
        self.swallow = swallow
        self.commits = 0
        self.rollbacks = 0
        self._snapshot = None

    def __enter__(self):
        if self._snapshot is not None:
            raise RuntimeError("transaction already open")
        self._snapshot = copy.deepcopy(self.store)
        return self.store

    def __exit__(self, kind, value, tb):
        snapshot = self._snapshot
        self._snapshot = None
        if kind is None:
            self.commits += 1
            return False
        self.store.clear()
        self.store.update(snapshot)
        self.rollbacks += 1
        return issubclass(kind, self.swallow)''',
    explanation=r'''`__exit__` is called with the exception details, so it can undo the work and decide whether the exception goes on. Restoring **in place** (`clear` then `update`) keeps the dict that callers already hold. The snapshot is a deep copy, otherwise a shared inner list would keep the new items after a rollback. Returning `issubclass(kind, self.swallow)` is `False` for an empty tuple, so the default lets every exception propagate, which is almost always what you want.''',
    hints=[
        r'''Take the snapshot in `__enter__` with `copy.deepcopy`; a shallow copy shares the inner lists.''',
        r'''To restore the same dict object, clear it and update it from the snapshot; do not rebind a new dict.''',
        r'''`__exit__` returns a truthy value only to swallow. `issubclass(kind, ())` is `False`, so an empty tuple needs no special case.''',
    ],
),

P(
    slug='cm-exit-stack', title='Context Manager: Your Own ExitStack', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Build a stack that enters many context managers and callbacks, unwinds them in reverse, keeps going when a cleanup fails, and can hand its cleanups to another stack.',
    related=[
        {'slug': 'python-context-manager-pool', 'why': 'One resource instead of many.'},
        {'slug': 'lld-timeout-connection-pool', 'why': 'Releasing resources in a safe order.'},
    ],
    statement=r'''Write `MiniExitStack`, a small version of `contextlib.ExitStack`.

- `enter_context(cm)` calls `cm.__enter__()`, remembers `cm.__exit__` and returns the value `__enter__` returned. An object whose type has no `__enter__` or no `__exit__` raises `TypeError` and nothing is remembered. If `__enter__` itself raises, nothing is remembered and the error propagates.
- `callback(fn, *args, **kwargs)` remembers a plain function to call at unwind time (no exception details are passed to it) and returns `fn`.
- The stack itself is a context manager: `__enter__` returns the stack, and `close()` is the same as leaving the block with no error.
- When the block ends, the remembered cleanups run in **reverse order** (last in, first out). Each cleanup gets `(exc_type, exc, tb)` of the exception **as it stands at that moment**: the original one, or `(None, None, None)`.
- If a cleanup returns a truthy value while an exception is being handled, the exception is **suppressed**: later cleanups see `(None, None, None)` and `__exit__` of the stack returns `True`. Without an exception, `__exit__` returns `False` whatever the cleanups return.
- If a cleanup **raises**, the remaining cleanups still run; they see the new exception, and in the end the **new** exception is raised (it replaces the old one).
- Otherwise the stack returns `False` and the original exception goes on.
- Every cleanup runs once: a second `close()` does nothing.
- `pop_all()` returns a **new** `MiniExitStack` that now owns every cleanup, and leaves this one empty (so leaving this block does nothing). It is how you keep resources open when setup succeeds.

**Example**

```python
log = []
with MiniExitStack() as stack:
    stack.callback(log.append, "first registered")
    stack.callback(log.append, "second registered")
log     # ['second registered', 'first registered']
```''',
    starter=r'''class MiniExitStack:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Rec:
    def __init__(self, name, log, suppress=False, fail=None):
        self.name, self.log, self.suppress, self.fail = name, log, suppress, fail

    def __enter__(self):
        self.log.append("enter " + self.name)
        return self.name.upper()

    def __exit__(self, kind, value, tb):
        self.log.append("exit " + self.name + " " + (kind.__name__ if kind else "-"))
        if self.fail:
            raise self.fail
        return self.suppress

log = []
with MiniExitStack() as stack:
    assert isinstance(stack, MiniExitStack)
    assert stack.enter_context(Rec("a", log)) == "A"
    assert stack.enter_context(Rec("b", log)) == "B"
    stack.callback(log.append, "cb")
assert log == ["enter a", "enter b", "cb", "exit b -", "exit a -"]
log = []
def work(x, y=0):
    log.append((x, y))
    return "ignored"
with MiniExitStack() as stack:
    assert stack.callback(work, 1, y=2) is work
assert log == [(1, 2)]
log = []
try:
    with MiniExitStack() as stack:
        stack.enter_context(Rec("a", log))
        stack.enter_context(Rec("b", log))
        raise ValueError("boom")
except ValueError as error:
    assert str(error) == "boom"
else:
    raise AssertionError("must propagate")
assert log == ["enter a", "enter b", "exit b ValueError", "exit a ValueError"]
seen = []
class Spy:
    def __enter__(self):
        return self
    def __exit__(self, kind, value, tb):
        seen.append((kind, value))
        return False
original = KeyError("k")
try:
    with MiniExitStack() as stack:
        stack.enter_context(Spy())
        raise original
except KeyError as error:
    assert error is original
assert seen == [(KeyError, original)]
log = []
with MiniExitStack() as stack:
    stack.enter_context(Rec("a", log))
    stack.enter_context(Rec("b", log, suppress=True))
    stack.enter_context(Rec("c", log))
    raise KeyError("quiet")
assert log == ["enter a", "enter b", "enter c", "exit c KeyError", "exit b KeyError", "exit a -"]
log = []
quiet = MiniExitStack()
quiet.enter_context(Rec("a", log, suppress=True))
assert quiet.__exit__(KeyError, KeyError("x"), None) is True
quiet.enter_context(Rec("b", log, suppress=True))
assert quiet.__exit__(None, None, None) is False
log = []
try:
    with MiniExitStack() as stack:
        stack.enter_context(Rec("a", log))
        stack.enter_context(Rec("b", log, fail=RuntimeError("cleanup broke")))
        stack.enter_context(Rec("c", log))
        raise ValueError("first")
except RuntimeError as error:
    assert str(error) == "cleanup broke"
else:
    raise AssertionError("the new error must be raised")
assert log == ["enter a", "enter b", "enter c", "exit c ValueError", "exit b ValueError", "exit a RuntimeError"]
log = []
try:
    with MiniExitStack() as stack:
        stack.enter_context(Rec("a", log))
        stack.enter_context(Rec("b", log, fail=RuntimeError("only cleanup fails")))
except RuntimeError as error:
    assert str(error) == "only cleanup fails"
else:
    raise AssertionError("a failing cleanup must raise")
assert log == ["enter a", "enter b", "exit b -", "exit a RuntimeError"]
log = []
class Broken:
    def __enter__(self):
        raise OSError("cannot open")
    def __exit__(self, kind, value, tb):
        log.append("never")
try:
    with MiniExitStack() as stack:
        stack.enter_context(Rec("a", log))
        stack.enter_context(Broken())
except OSError as error:
    assert str(error) == "cannot open"
assert log == ["enter a", "exit a OSError"]
log = []
with MiniExitStack() as stack:
    stack.enter_context(Rec("a", log))
    keep = stack.pop_all()
    assert isinstance(keep, MiniExitStack) and keep is not stack
assert log == ["enter a"]
keep.close()
assert log == ["enter a", "exit a -"]
keep.close()
assert log == ["enter a", "exit a -"]
log = []
try:
    with MiniExitStack() as stack:
        stack.enter_context(Rec("a", log))
        moved = stack.pop_all()
        raise ValueError("late")
except ValueError:
    pass
assert log == ["enter a"]
moved.__exit__(ValueError, ValueError("x"), None)
assert log == ["enter a", "exit a ValueError"]
log = []
stack = MiniExitStack()
stack.callback(log.append, 1)
stack.close()
stack.close()
assert log == [1]
assert MiniExitStack().__exit__(None, None, None) is False
log = []
try:
    with MiniExitStack() as stack:
        stack.enter_context(Rec("a", log))
        stack.callback(lambda: True)
        raise ValueError("still raised")
except ValueError:
    pass
else:
    raise AssertionError("a callback result must not suppress")
log = []
with MiniExitStack() as stack:
    stack.enter_context(Rec("s", log, suppress=True))
    stack.enter_context(Rec("f", log, fail=RuntimeError("seen by s")))
assert log == ["enter s", "enter f", "exit f -", "exit s RuntimeError"]
log = []
try:
    with MiniExitStack() as stack:
        stack.enter_context(Rec("a", log))
        stack.enter_context(Rec("b", log, fail=KeyboardInterrupt("stop")))
except KeyboardInterrupt:
    pass
else:
    raise AssertionError("a BaseException from a cleanup must come out")
assert log == ["enter a", "enter b", "exit b -", "exit a KeyboardInterrupt"]
assert raises(TypeError, MiniExitStack().enter_context, 42)
assert raises(TypeError, MiniExitStack().enter_context, object())
class OnlyEnter:
    def __enter__(self):
        return 1
assert raises(TypeError, MiniExitStack().enter_context, OnlyEnter())''',
    solution=r'''class MiniExitStack:
    def __init__(self):
        self._exits = []

    def __enter__(self):
        return self

    def enter_context(self, cm):
        kind = type(cm)
        if not hasattr(kind, "__enter__") or not hasattr(kind, "__exit__"):
            raise TypeError("not a context manager")
        value = kind.__enter__(cm)
        self._exits.append(lambda exc_type, exc, tb: kind.__exit__(cm, exc_type, exc, tb))
        return value

    def callback(self, fn, *args, **kwargs):
        def run(exc_type, exc, tb):
            fn(*args, **kwargs)
            return False
        self._exits.append(run)
        return fn

    def pop_all(self):
        other = MiniExitStack()
        other._exits = self._exits
        self._exits = []
        return other

    def close(self):
        self.__exit__(None, None, None)

    def __exit__(self, exc_type, exc, tb):
        received = exc_type is not None
        suppressed = False
        pending = False
        while self._exits:
            cleanup = self._exits.pop()
            try:
                if cleanup(exc_type, exc, tb):
                    suppressed = True
                    pending = False
                    exc_type, exc, tb = None, None, None
            except BaseException as error:
                pending = True
                exc_type, exc, tb = type(error), error, error.__traceback__
        if pending:
            raise exc
        return received and suppressed''',
    explanation=r'''The loop is the whole idea: pop the last cleanup, call it with the exception as it stands now, and let the answer change what the next cleanup sees. A truthy answer clears the exception; a raised error replaces it but never stops the loop, because the remaining resources still have to be released. At the end a cleanup's error is raised, and the stack only reports "suppressed" if there was an exception to suppress. `pop_all` moves the list into a new stack, which is how code keeps several resources open after setup succeeded.''',
    hints=[
        r'''Keep a list of functions with the signature `(exc_type, exc, tb)`; a `callback` is one that ignores the arguments and returns `False`.''',
        r'''In `__exit__`, pop from the end. Track three things: the exception the next cleanup should see, whether something suppressed it, and whether a cleanup raised.''',
        r'''Catch `BaseException` around each cleanup, store the new error, and keep looping; raise it only after the list is empty.''',
    ],
),
P(
    slug='cm-generator-contextmanager', title='Context Manager: Write @contextmanager Yourself', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Turn a generator with one yield into a context manager: run the setup, hand over the value, throw the body error into the generator, and reject generators that misbehave.',
    related=[
        {'slug': 'python-context-manager-pool', 'why': 'A context manager written as a class.'},
        {'slug': 'lld-object-pool', 'why': 'Setup before the yield, release in finally.'},
    ],
    statement=r'''Write `contextmanager(func)`, the decorator from `contextlib`, without importing it.

- `contextmanager(func)` returns a function `helper(*args, **kwargs)`; each call creates a **new** generator `func(*args, **kwargs)` and returns an object usable in a `with` statement. `helper` keeps the `__name__` and `__doc__` of `func`. If `func` is not callable, raise `TypeError`.
- `__enter__` runs the generator up to its first `yield` and returns the yielded value. If the generator finishes without yielding, raise `RuntimeError`.
- Leaving the block **without** an exception resumes the generator once more. It must finish (that is the cleanup). If it yields a second time, raise `RuntimeError`.
- Leaving the block **with** an exception throws that exception **into the generator** at the `yield`:
  - if the generator does not catch it, the same exception comes out again, and `__exit__` returns `False` (the exception goes on);
  - if the generator catches it and finishes, `__exit__` returns `True` (the exception is suppressed);
  - if the generator raises a different exception, that one propagates (so `raise Other from err` works);
  - if the generator yields again after catching it, raise `RuntimeError`.
- `__exit__` can be called with an exception class and no instance (`value is None`): it must still work.

**Example**

```python
@contextmanager
def opened(log):
    log.append("open")
    try:
        yield "res"
    finally:
        log.append("close")

log = []
with opened(log) as r:
    log.append(r)
log     # ['open', 'res', 'close']
```''',
    starter=r'''def contextmanager(func):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

log = []
@contextmanager
def res(name):
    """Open a named resource."""
    log.append("open " + name)
    try:
        yield name.upper()
    finally:
        log.append("close " + name)
with res("a") as v:
    assert v == "A"
    log.append("body")
assert log == ["open a", "body", "close a"]
assert res.__name__ == "res" and res.__doc__ == "Open a named resource."
log.clear()
with res("x") as one:
    with res("y") as two:
        assert (one, two) == ("X", "Y")
assert log == ["open x", "open y", "close y", "close x"]
log.clear()
failure = ValueError("boom")
try:
    with res("b"):
        raise failure
except ValueError as error:
    assert error is failure
else:
    raise AssertionError("must propagate")
assert log == ["open b", "close b"]
log.clear()
def early():
    with res("r"):
        return "done"
assert early() == "done" and log == ["open r", "close r"]
@contextmanager
def quiet(*kinds):
    try:
        yield
    except kinds:
        log.append("swallowed")
log.clear()
with quiet(KeyError):
    raise KeyError("k")
log.append("after")
assert log == ["swallowed", "after"]
try:
    with quiet(KeyError):
        raise ValueError("other")
except ValueError:
    log.append("propagated")
assert log == ["swallowed", "after", "propagated"]
@contextmanager
def translate():
    try:
        yield
    except KeyError as err:
        raise LookupError("wrapped") from err
try:
    with translate():
        raise KeyError("inner")
except LookupError as error:
    assert str(error) == "wrapped" and isinstance(error.__cause__, KeyError)
else:
    raise AssertionError("the new error must come out")
@contextmanager
def never():
    return
    yield
assert raises(RuntimeError, never().__enter__)
@contextmanager
def twice():
    yield 1
    yield 2
cm = twice()
assert cm.__enter__() == 1
assert raises(RuntimeError, cm.__exit__, None, None, None)
@contextmanager
def stubborn():
    try:
        yield
    except Exception:
        yield
cm = stubborn()
cm.__enter__()
assert raises(RuntimeError, cm.__exit__, ValueError, ValueError("v"), None)
cm = res("c")
cm.__enter__()
assert cm.__exit__(ValueError, None, None) is False
cm = quiet(ValueError)
cm.__enter__()
assert cm.__exit__(ValueError, None, None) is True
cm = res("d")
cm.__enter__()
assert cm.__exit__(None, None, None) is False
@contextmanager
def args(a, b=2, *, c=3):
    yield (a, b, c)
with args(1, c=9) as got:
    assert got == (1, 2, 9)
first, second = args(1), args(1)
assert first is not second
assert raises(TypeError, contextmanager, 5)
assert raises(TypeError, contextmanager(lambda: 5)().__enter__)''',
    solution=r'''import functools


class _GeneratorContext:
    def __init__(self, gen):
        self._gen = gen

    def __enter__(self):
        try:
            return next(self._gen)
        except StopIteration:
            raise RuntimeError("generator didn't yield") from None

    def __exit__(self, exc_type, exc, tb):
        if exc_type is None:
            try:
                next(self._gen)
            except StopIteration:
                return False
            raise RuntimeError("generator didn't stop")
        if exc is None:
            exc = exc_type()
        try:
            self._gen.throw(exc)
        except StopIteration:
            return True
        except BaseException as error:
            if error is exc:
                return False
            raise
        raise RuntimeError("generator didn't stop after throw()")


def contextmanager(func):
    if not callable(func):
        raise TypeError("contextmanager needs a callable")

    @functools.wraps(func)
    def helper(*args, **kwargs):
        return _GeneratorContext(func(*args, **kwargs))
    return helper''',
    explanation=r'''The generator is split at its `yield`: the part before is `__enter__`, the part after is `__exit__`. On a normal exit you resume it and it must finish. On an error you `throw` the error in, so the generator's own `try/finally` or `except` sees it. Three outcomes then matter: the same error comes back (propagate, return `False`), the generator ends quietly (suppressed, return `True`), or a different error appears (let it propagate). Each call to `helper` makes a fresh generator, which is why the same function can be used again and nested.''',
    hints=[
        r'''`__enter__` is `next(gen)`; turn a `StopIteration` there into a `RuntimeError`.''',
        r'''With an error, call `gen.throw(exc)`. If `exc` is `None` build it with `exc_type()`.''',
        r'''After `throw`, three outcomes: it raises the same error (return `False`), it raises `StopIteration` (return `True`), or it returns normally (the generator yielded again: `RuntimeError`).''',
    ],
),
]
