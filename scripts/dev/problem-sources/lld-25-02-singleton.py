# LLD 25.2 (Singleton): a singleton decorator, lazy creation with a double check, and shared settings that tests can override safely.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-02-singleton.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/02-singleton/README.md'

PROBLEMS = [
P(
    slug='singleton-class-decorator', title='Singleton: A Decorator That Keeps One Instance', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a class decorator so the class always returns its one instance, runs its constructor once, and can be reset for tests.',
    related=[
        {'slug': 'lifetime-container', 'why': 'Also one shared instance created on demand.'},
        {'slug': 'lld-testable-order-service', 'why': 'The testable alternative to a global.'},
    ],
    statement=r'''Write `singleton(cls)`, a class decorator.

- `cls` must be a class, otherwise `ValueError`.
- The **first** call `Cls(*args, **kwargs)` builds the instance, running the class's own `__init__` with those arguments **once**. If that `__init__` raises, nothing is stored and the exception reaches the caller.
- Every later call returns **the same object**, and the original `__init__` is **not** run again. A later call may pass no arguments or the **same** arguments as the first call; any other arguments raise `ValueError` (the instance is unchanged).
- `Cls.reset()` forgets the instance, so the next call builds a new one (this is for tests).
- The decorated name is still the class, so `isinstance(Cls(), Cls)` is `True`.

**Examples**

```python
@singleton
class Config:
    def __init__(self, env="dev"):
        self.env = env

Config("prod") is Config()      # True
Config("test")                  # ValueError (already built with "prod")
```''',
    starter=r'''def singleton(cls):
    ...''',
    tests=r'''def raises(error, call, *args, **kwargs):
    try:
        call(*args, **kwargs)
    except error:
        return True
    except Exception:
        return False
    return False

calls = []
@singleton
class Config:
    def __init__(self, env="dev", debug=False):
        calls.append((env, debug))
        self.env, self.debug = env, debug
a = Config("prod")
assert Config("prod") is a and Config() is a
assert calls == [("prod", False)] and a.env == "prod"
assert raises(ValueError, Config, "test") and raises(ValueError, Config, "prod", True) and raises(ValueError, Config, debug=True)
assert Config() is a and a.env == "prod" and calls == [("prod", False)]
assert isinstance(a, Config) and Config.__name__ == "Config"
Config.reset()
b = Config("test", debug=True)
assert b is not a and b.env == "test" and calls == [("prod", False), ("test", True)]
assert Config("test", debug=True) is b and raises(ValueError, Config, debug=True, env="test")
Config.reset()
c = Config()
assert c.env == "dev" and Config() is c and raises(ValueError, Config, "dev")
assert raises(ValueError, Config, "dev", debug=True)
@singleton
class Other:
    pass
o = Other()
assert Other() is o and o is not c and not isinstance(o, Config)
Other.reset()
assert Other() is not o
@singleton
class Boom:
    attempts = 0

    def __init__(self, fail=False):
        Boom.attempts += 1
        if fail:
            raise RuntimeError("no")
        self.ok = True
assert raises(RuntimeError, Boom, True) and Boom.attempts == 1
good = Boom()
assert good.ok and Boom() is good and Boom.attempts == 2
for bad in (5, "Config", None, lambda: 1, Config()):
    assert raises(ValueError, singleton, bad), bad
@singleton
class Lists:
    def __init__(self, items=None):
        self.items = items
first = Lists([1, 2])
assert Lists([1, 2]) is first and raises(ValueError, Lists, [3])
Lists.reset()
assert Lists([3]).items == [3]
assert Config.reset() is None''',
    solution=r'''def singleton(cls):
    if not isinstance(cls, type):
        raise ValueError("singleton decorates a class")
    state = {"instance": None, "key": None}
    original_init = cls.__init__

    def __new__(klass, *args, **kwargs):
        key = (args, tuple(sorted(kwargs.items())))
        if state["instance"] is None:
            obj = object.__new__(klass)
            original_init(obj, *args, **kwargs)
            state["instance"], state["key"] = obj, key
        elif key != ((), ()) and key != state["key"]:
            raise ValueError("already built with other arguments")
        return state["instance"]

    def __init__(self, *args, **kwargs):
        pass

    def reset():
        state["instance"] = None
        state["key"] = None

    cls.__new__ = __new__
    cls.__init__ = __init__
    cls.reset = staticmethod(reset)
    return cls''',
    explanation=r'''Python calls `__new__` to **create** and then `__init__` to **fill in**. The decorator replaces both: `__new__` builds the object once (running the class's own `__init__` itself, so a failing constructor stores nothing), and the replacement `__init__` does nothing, so asking for the instance again does not run the constructor on the already-built object.

The argument check is the part people forget: `Config("test")` after `Config("prod")` would otherwise silently return a prod config, and the caller would never know. Failing loudly is better than hidden global state, and `reset()` is the admission the lecture makes: a singleton needs an escape hatch for tests, which is exactly why injecting the object is usually the better design.''',
    hints=[
        r'''Keep the instance and the first call's arguments in a dict captured by the decorator.''',
        r'''Replace `__init__` with a no-op after saving the original, and call the original once inside `__new__`.''',
        r'''Build with `object.__new__(klass)`, and store the instance only after the original `__init__` has succeeded.''',
    ],
),
P(
    slug='singleton-lazy-holder', title='Singleton: Lazy Creation With a Double Check', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Create the shared object on first use, once, even when two callers race, with a fast path that never takes the lock.',
    related=[
        {'slug': 'python-thread-safe-counter-and-lock', 'why': 'Also protects shared state with a lock.'},
        {'slug': 'lifetime-container', 'why': 'Also creates one shared instance on demand.'},
    ],
    statement=r'''Write the thread-safe lazy part of a singleton as `LazyHolder(factory, lock=None)`.

- `factory` must be callable (`ValueError`). `lock` is `None` (use a new `threading.Lock()`) or an object that works in a `with` statement (has `__enter__` and `__exit__`), else `ValueError`.
- `get()` returns the value, calling `factory()` **only the first time**. A value of `None` still counts as "created".
- **Fast path:** once the value exists, `get()` must not touch the lock at all.
- **Double check:** the check is repeated **inside** the lock, because another caller may have created the value while this one waited.
- If `factory()` raises, the exception reaches the caller and nothing is stored; the next `get()` tries again.
- `reset()` forgets the value (under the lock), so the next `get()` creates it again.

**Examples**

```python
holder = LazyHolder(lambda: object())
holder.get() is holder.get()    # True; the factory ran once
```''',
    starter=r'''import threading


class LazyHolder:
    def __init__(self, factory, lock=None):
        ...

    def get(self):
        ...

    def reset(self):
        ...''',
    tests=r'''import threading

def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class SpyLock:
    def __init__(self, on_enter=None):
        self.entered = 0
        self.exited = 0
        self.on_enter = on_enter

    def __enter__(self):
        self.entered += 1
        if self.on_enter:
            hook, self.on_enter = self.on_enter, None
            hook()
        return self

    def __exit__(self, *exc):
        self.exited += 1
        return False
made = []
def factory():
    made.append(1)
    return object()
h = LazyHolder(factory)
v = h.get()
assert h.get() is v and h.get() is v and len(made) == 1
spy = SpyLock()
h2 = LazyHolder(factory, spy)
first = h2.get()
assert spy.entered == 1 and spy.exited == 1
assert h2.get() is first and h2.get() is first and spy.entered == 1
before = len(made)
spy2 = SpyLock()
h3 = LazyHolder(factory, spy2)
rival = {}
spy2.on_enter = lambda: rival.setdefault("v", h3.get())
got = h3.get()
assert got is rival["v"] and len(made) == before + 1 and spy2.entered == 2 and spy2.exited == 2
assert h3.get() is got and spy2.entered == 2
none_calls = []
hn = LazyHolder(lambda: none_calls.append(1))
assert hn.get() is None and hn.get() is None and len(none_calls) == 1
tries = []
def flaky():
    tries.append(1)
    if len(tries) == 1:
        raise RuntimeError("first time fails")
    return "ok"
hf = LazyHolder(flaky)
assert raises(RuntimeError, hf.get) and len(tries) == 1
assert hf.get() == "ok" and hf.get() == "ok" and len(tries) == 2
spy3 = SpyLock()
hr = LazyHolder(factory, spy3)
x = hr.get()
hr.reset()
assert spy3.entered == 2 and spy3.exited == 2
y = hr.get()
assert y is not x and hr.get() is y
spy4 = SpyLock()
def boom():
    raise KeyError("x")
hb = LazyHolder(boom, spy4)
assert raises(KeyError, hb.get) and spy4.entered == 1 and spy4.exited == 1
for bad in (None, 5, "f", [1]):
    assert raises(ValueError, LazyHolder, bad), bad
for bad in (5, "lock", object(), lambda: 1):
    assert raises(ValueError, LazyHolder, factory, bad), bad
class OnlyEnter:
    def __enter__(self):
        return self
class OnlyExit:
    def __exit__(self, *exc):
        return False
assert raises(ValueError, LazyHolder, factory, OnlyEnter()) and raises(ValueError, LazyHolder, factory, OnlyExit())
spy5 = SpyLock()
hz = LazyHolder(lambda: None, spy5)
assert hz.get() is None and hz.get() is None and hz.get() is None and spy5.entered == 1
real = threading.Lock()
hl = LazyHolder(factory, real)
hl.get()
assert real.locked() is False
assert LazyHolder(factory, None).get() is not None
cnt = []
hc = LazyHolder(lambda: cnt.append(1) or len(cnt))
assert hc.get() == 1 and hc.get() == 1 and hc.reset() is None and hc.get() == 2''',
    solution=r'''import threading


class LazyHolder:
    def __init__(self, factory, lock=None):
        if not callable(factory):
            raise ValueError("factory must be callable")
        if lock is None:
            lock = threading.Lock()
        elif not (hasattr(lock, "__enter__") and hasattr(lock, "__exit__")):
            raise ValueError("lock must work in a with statement")
        self._factory = factory
        self._lock = lock
        self._ready = False
        self._value = None

    def get(self):
        if self._ready:
            return self._value
        with self._lock:
            if not self._ready:
                self._value = self._factory()
                self._ready = True
        return self._value

    def reset(self):
        with self._lock:
            self._ready = False
            self._value = None''',
    explanation=r'''This is **double-checked locking**. The first check (before the lock) keeps every call after the first fast and lock-free. The second check (inside the lock) is the one that makes it correct: two callers can both see "not ready", but only one gets the lock first, and the other must look again when it gets in, otherwise it creates a second instance.

The tests simulate the race without real threads: the spy lock runs a callback at the moment of `__enter__`, as if another caller had finished just then. `_ready` is a separate flag because `None` is a legitimate value, and the value is stored only after `factory()` returns, so a failing factory leaves the holder ready to try again.''',
    hints=[
        r'''Use a separate `_ready` flag rather than testing the value for `None`.''',
        r'''Check `_ready` before the lock, then again inside the `with`.''',
        r'''Assign `_ready = True` only after the factory call has returned.''',
    ],
),
P(
    slug='singleton-overridable-settings', title='Singleton: Shared Settings That Tests Can Override', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write shared settings with a context manager that changes them for one block and always puts them back, even after an error.',
    related=[
        {'slug': 'lld-testable-order-service', 'why': 'Also makes a global testable.'},
        {'slug': 'order-processor-di', 'why': 'The injected alternative.'},
    ],
    statement=r'''Global state hurts tests because one test's change leaks into the next. Write a `Settings` class that is shared by design but safe to override.

All members are class-level (no instances are made). The setting names and defaults are `debug=False` and `timeout=30`.

- `Settings.get(name)` returns the current value; an unknown name raises `KeyError`.
- `Settings.set(name, value)` changes it for good; an unknown name raises `KeyError`.
- `Settings.snapshot()` returns a **copy** of all settings as a dict.
- `Settings.reset()` restores the defaults.
- `Settings.using(**changes)` is a context manager: inside the `with` block the changes apply; when the block ends **for any reason, including an exception**, the earlier values come back. Unknown names raise `KeyError` **when `using` is called**, before the block starts. Blocks can be nested.

**Examples**

```python
with Settings.using(debug=True, timeout=1):
    Settings.get("debug")     # True
Settings.get("debug")         # False again
```''',
    starter=r'''class Settings:
    @classmethod
    def get(cls, name):
        ...

    @classmethod
    def set(cls, name, value):
        ...

    @classmethod
    def snapshot(cls):
        ...

    @classmethod
    def reset(cls):
        ...

    @classmethod
    def using(cls, **changes):
        ...''',
    tests=r'''def raises(error, call, *args, **kwargs):
    try:
        call(*args, **kwargs)
    except error:
        return True
    except Exception:
        return False
    return False

Settings.reset()
assert Settings.get("debug") is False and Settings.get("timeout") == 30
assert Settings.snapshot() == {"debug": False, "timeout": 30}
snap = Settings.snapshot()
snap["debug"] = True
assert Settings.get("debug") is False
assert raises(KeyError, Settings.get, "color") and raises(KeyError, Settings.set, "color", 1)
with Settings.using(debug=True, timeout=1):
    assert Settings.get("debug") is True and Settings.get("timeout") == 1
assert Settings.get("debug") is False and Settings.get("timeout") == 30
with Settings.using(timeout=5):
    assert Settings.get("timeout") == 5 and Settings.get("debug") is False
assert Settings.get("timeout") == 30
try:
    with Settings.using(debug=True):
        raise RuntimeError("boom")
except RuntimeError:
    pass
assert Settings.get("debug") is False
with Settings.using(timeout=10):
    with Settings.using(timeout=20, debug=True):
        assert Settings.snapshot() == {"debug": True, "timeout": 20}
    assert Settings.snapshot() == {"debug": False, "timeout": 10}
assert Settings.snapshot() == {"debug": False, "timeout": 30}
Settings.set("timeout", 60)
with Settings.using(timeout=1):
    pass
assert Settings.get("timeout") == 60
with Settings.using(debug=True):
    Settings.set("timeout", 99)
assert Settings.get("timeout") == 99 and Settings.get("debug") is False
Settings.set("debug", True)
assert Settings.snapshot() == {"debug": True, "timeout": 99}
Settings.reset()
assert Settings.snapshot() == {"debug": False, "timeout": 30}
assert raises(KeyError, Settings.using, color="red") and raises(KeyError, Settings.using, debug=True, color="red")
assert Settings.get("debug") is False
with Settings.using():
    assert Settings.snapshot() == {"debug": False, "timeout": 30}
cm = Settings.using(debug=True)
assert Settings.get("debug") is False
with cm:
    assert Settings.get("debug") is True
assert Settings.get("debug") is False
with Settings.using(debug=True):
    Settings.reset()
assert Settings.get("debug") is False
assert Settings() is not None and Settings.get("timeout") == 30''',
    solution=r'''from contextlib import contextmanager


class Settings:
    _DEFAULTS = {"debug": False, "timeout": 30}
    _values = dict(_DEFAULTS)

    @classmethod
    def get(cls, name):
        return cls._values[name]

    @classmethod
    def set(cls, name, value):
        if name not in cls._values:
            raise KeyError(name)
        cls._values[name] = value

    @classmethod
    def snapshot(cls):
        return dict(cls._values)

    @classmethod
    def reset(cls):
        cls._values = dict(cls._DEFAULTS)

    @classmethod
    def using(cls, **changes):
        for name in changes:
            if name not in cls._values:
                raise KeyError(name)
        return cls._block(changes)

    @classmethod
    @contextmanager
    def _block(cls, changes):
        earlier = {name: cls._values[name] for name in changes}
        cls._values.update(changes)
        try:
            yield
        finally:
            cls._values.update(earlier)''',
    explanation=r'''Shared state is not the problem; **leaking** it is. `using` is the standard cure: save only the keys you are about to change, apply the new values, and restore in a `finally`, so an exception inside the block cannot leave the override behind. Nesting works because each block restores exactly what *it* replaced.

Two details are tested on purpose: `using` validates the names when it is **called** (not when the block starts), so a typo fails at the line you wrote; and `snapshot()` returns a copy, so a test cannot change the settings by editing the dict it was given. This is the pattern that makes a global tolerable, but the lecture's real advice still stands: pass the settings in and you will not need it.''',
    hints=[
        r'''Keep defaults in one dict and the live values in another, so `reset` is a copy.''',
        r'''Validate names in `using`, then return a generator-based context manager.''',
        r'''Restore the saved values in a `finally` block, not after the `yield`.''',
    ],
),
]
