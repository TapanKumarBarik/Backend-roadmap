# LLD 24.7 (Static members): three problems on a counter per class, a clock you can replace, and global state you can isolate.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-24-07-static-members.py
LECTURE = 'lld/24-oop-interview-questions/07-static-members-and-static-classes/README.md'

PROBLEMS = [
P(
    slug='static-ticket-ids', title='Static: A Counter for Each Class', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write tickets that number themselves with a class-level counter, where every subclass counts on its own and refused tickets use no number.',
    related=[
        {'slug': 'oop-static-and-class-methods', 'why': 'Also static methods and class methods.'},
        {'slug': 'oop-class-vs-instance-attributes', 'why': 'Also what is shared and what is per object.'},
    ],
    statement=r'''A class-level counter is shared by **every** instance, and also by every subclass unless you stop it. Build tickets where each class counts separately.

- `Ticket(title)`: `title` must be a non-empty string (after `strip()`), otherwise `ValueError`. Each successful ticket gets the next id of **its own class**, starting at `1`. `id` is a read-only property. A refused ticket uses **no** number.
- `Ticket.create(title)` is a **class method**: it returns `cls(title)` (so on a subclass it returns that subclass).
- `Ticket.issued()` is a class method returning how many ids this class has handed out.
- `Ticket.reset()` is a class method that sets this class's counter back to the start. It does not touch other classes.
- Every subclass (such as `class Bug(Ticket)`) starts its own counter at 1, independent of `Ticket` and of its siblings. Use `__init_subclass__`.

**Examples**

```python
class Bug(Ticket): pass

Ticket("a").id, Ticket("b").id   # 1, 2
Bug("x").id                      # 1   (its own counter)
Ticket.issued(), Bug.issued()    # 2, 1
```''',
    starter=r'''class Ticket:
    def __init_subclass__(cls, **kwargs):
        ...

    def __init__(self, title):
        ...

    @property
    def id(self):
        ...

    @classmethod
    def create(cls, title):
        ...

    @classmethod
    def issued(cls):
        ...

    @classmethod
    def reset(cls):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Bug(Ticket):
    pass
class Task(Ticket):
    pass
class Crash(Bug):
    pass
a, b = Ticket("a"), Ticket("b")
assert a.id == 1 and b.id == 2 and Ticket.issued() == 2
x = Bug("x")
assert x.id == 1 and Bug.issued() == 1 and Ticket.issued() == 2
y, z = Task("y"), Task("z")
assert y.id == 1 and z.id == 2 and Task.issued() == 2 and Bug.issued() == 1
c = Crash("c")
assert c.id == 1 and Crash.issued() == 1 and Bug.issued() == 1 and Bug("x2").id == 2
assert raises(ValueError, Ticket, "") and raises(ValueError, Ticket, "  ") and raises(ValueError, Ticket, 5) and raises(ValueError, Ticket, None)
assert Ticket.issued() == 2 and Ticket("c").id == 3
assert raises(ValueError, Bug, "") and Bug.issued() == 2
made = Bug.create("m")
assert type(made) is Bug and made.id == 3 and Bug.issued() == 3
tm = Ticket.create("t")
assert type(tm) is Ticket and tm.id == 4
assert raises(ValueError, Ticket.create, " ")
assert raises(AttributeError, setattr, a, 'id', 9)
Bug.reset()
assert Bug.issued() == 0 and Bug("again").id == 1 and Ticket.issued() == 4 and Task.issued() == 2 and Crash.issued() == 1
Ticket.reset()
assert Ticket.issued() == 0 and Ticket("n").id == 1 and Task.issued() == 2 and Bug.issued() == 1
class Fresh(Ticket):
    pass
assert Fresh.issued() == 0 and Fresh("f").id == 1''',
    solution=r'''class Ticket:
    _next = 1

    def __init_subclass__(cls, **kwargs):
        super().__init_subclass__(**kwargs)
        cls._next = 1

    def __init__(self, title):
        if type(title) is not str or not title.strip():
            raise ValueError("title must be a non-empty string")
        cls = type(self)
        self._id = cls._next
        cls._next += 1
        self.title = title

    @property
    def id(self):
        return self._id

    @classmethod
    def create(cls, title):
        return cls(title)

    @classmethod
    def issued(cls):
        return cls._next - 1

    @classmethod
    def reset(cls):
        cls._next = 1''',
    explanation=r'''If `_next` lived only on `Ticket`, then `Bug` would read **and write** it through inheritance: `cls._next += 1` on a subclass creates a new attribute on the subclass the first time, but it starts from the parent's current value, so the counts would not be independent. `__init_subclass__` runs when each subclass is **defined** and gives it its own `_next = 1`, so every class counts on its own.

The increment comes **after** the title check, so a refused ticket uses no number. `create` is a class method (`cls(title)`), which is what makes it work for subclasses; a static method could not know which class called it.''',
    hints=[
        r'''`__init_subclass__` runs when a subclass is defined; set `cls._next = 1` there.''',
        r'''In `__init__`, use `type(self)` so the right class's counter is used, and increase it only after the checks.''',
        r'''`issued()` is `cls._next - 1`.''',
    ],
),
P(
    slug='static-injected-clock', title='Static: Replace the Clock You Cannot Control', topic='python-fundamentals', difficulty='beginner', module=LECTURE,
    description='Write a session that gets "now" from a clock it is given instead of calling a global one, so its expiry can be tested without waiting.',
    related=[
        {'slug': 'lld-testable-token-service', 'why': 'Also a service made testable by injecting a clock.'},
        {'slug': 'order-processor-di', 'why': 'Also injecting what you want to replace.'},
    ],
    statement=r'''A call such as `time.time()` inside a class is a hidden **static** dependency: the test has to wait. The fix is to take the clock as an argument. Build a session.

- `Session(ttl, clock)`: `ttl` is a whole number of at least 1 (seconds, a `bool` is not accepted) and `clock` is a callable returning the current time as a number, otherwise `ValueError`. The session starts "now": it remembers `clock()`.
- `touch()` remembers `clock()` as the last activity. If the session was closed it raises `RuntimeError`. It returns `None`.
- `remaining()` returns `ttl - (clock() - last)`, but never less than `0`.
- `is_active()` is `True` while the session is not closed and `clock() - last < ttl` (so exactly `ttl` seconds after the last activity it is **already** inactive).
- `close()` closes it for good (`is_active()` is `False` afterwards, even if time has not passed) and returns `None`; closing twice is fine.

**Examples**

```python
now = [100]
s = Session(30, lambda: now[0])
now[0] = 129
s.is_active()      # True
now[0] = 130
s.is_active()      # False
```''',
    starter=r'''class Session:
    def __init__(self, ttl, clock):
        ...

    def touch(self):
        ...

    def remaining(self):
        ...

    def is_active(self):
        ...

    def close(self):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Clock:
    def __init__(self, now):
        self.now = now

    def __call__(self):
        return self.now
clock = Clock(100)
s = Session(30, clock)
assert s.is_active() is True and s.remaining() == 30
clock.now = 129
assert s.is_active() is True and s.remaining() == 1
clock.now = 130
assert s.is_active() is False and s.remaining() == 0
clock.now = 500
assert s.is_active() is False and s.remaining() == 0
t = Session(10, clock)
clock.now = 505
assert t.is_active() is True and t.remaining() == 5
assert t.touch() is None and t.remaining() == 10
clock.now = 514
assert t.is_active() is True
clock.now = 515
assert t.is_active() is False
clock.now = 600
u = Session(10, clock)
clock.now = 603
assert u.remaining() == 7
u.touch()
assert u.remaining() == 10
clock.now = 612
assert u.remaining() == 1 and u.is_active() is True
assert u.close() is None and u.is_active() is False and u.remaining() == 0
assert raises(RuntimeError, u.touch)
assert u.close() is None and u.is_active() is False
v = Session(5, clock)
v.close()
assert v.is_active() is False
assert raises(RuntimeError, v.touch)
w = Session(1, lambda: 0.0)
assert w.is_active() is True
fl = Clock(10.5)
f = Session(2, fl)
fl.now = 12.25
assert f.is_active() is True and f.remaining() == 0.25
fl.now = 12.5
assert f.is_active() is False
other = Session(30, Clock(0))
assert other.remaining() == 30
assert raises(ValueError, Session, 0, clock) and raises(ValueError, Session, -1, clock) and raises(ValueError, Session, 1.5, clock) and raises(ValueError, Session, True, clock)
assert raises(ValueError, Session, 10, None) and raises(ValueError, Session, 10, 5) and raises(ValueError, Session, 10, "now")''',
    solution=r'''class Session:
    def __init__(self, ttl, clock):
        if type(ttl) is not int or ttl < 1:
            raise ValueError("ttl must be a whole number of at least 1")
        if not callable(clock):
            raise ValueError("clock must be callable")
        self._ttl = ttl
        self._clock = clock
        self._last = clock()
        self._closed = False

    def touch(self):
        if self._closed:
            raise RuntimeError("the session is closed")
        self._last = self._clock()

    def remaining(self):
        if self._closed:
            return 0
        return max(0, self._ttl - (self._clock() - self._last))

    def is_active(self):
        return not self._closed and self._clock() - self._last < self._ttl

    def close(self):
        self._closed = True''',
    explanation=r'''The only thing that knows the time is the `clock` that was **handed in**. In production you would pass `time.time`; in the test you pass a `Clock` object you can move by hand, so "30 seconds later" takes no time at all. If the class called `time.time()` itself, the test would have to sleep, or patch a global.

The comparison is `< ttl`, so the session is inactive **exactly** at `ttl` seconds; that boundary is the usual off-by-one an interviewer will probe. `remaining()` is clamped at 0, and a closed session reports `0` too, so the two methods always agree with `is_active()`.''',
    hints=[
        r'''Store the clock in `self._clock` and call it every time you need the time.''',
        r'''Active means `clock() - last < ttl`, so exactly `ttl` seconds later it is already over.''',
        r'''Clamp `remaining()` with `max(0, ...)`.''',
    ],
),
P(
    slug='static-isolated-registry', title='Static: Global State You Can Put Back', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a static registry (a class that is never instantiated) with a context manager that restores it, so one test cannot pollute the next.',
    related=[
        {'slug': 'sender-registry', 'why': 'Also a registry of named things.'},
        {'slug': 'lld-testable-feature-flags', 'why': 'Also global-looking state made safe to test.'},
    ],
    statement=r'''A static class holds **global state**, which is exactly why tests that share it break each other. Build a registry plus the tool that makes it safe to test.

- `Registry` is never instantiated: `Registry()` raises `TypeError`.
- `Registry.register(name, item)` is a class method: `name` must be a non-empty string (after `strip()`), otherwise `ValueError`; registering a name that already exists raises `KeyError`. It returns `None`.
- `Registry.get(name)` returns the item or raises `KeyError`.
- `Registry.names()` returns the registered names as a **sorted list**.
- `Registry.isolated()` is a class method used as a context manager (`with Registry.isolated():`). Whatever happens to the registry inside the block (names added, or everything cleared) is **undone** when the block ends, normally **or** with an exception, and an exception from the block is not hidden. Blocks can be nested.
- `Registry.clear()` removes everything.

**Examples**

```python
Registry.register("a", 1)
with Registry.isolated():
    Registry.register("b", 2)
    Registry.names()      # ['a', 'b']
Registry.names()          # ['a']
```''',
    starter=r'''from contextlib import contextmanager


class Registry:
    def __init__(self):
        ...

    @classmethod
    def register(cls, name, item):
        ...

    @classmethod
    def get(cls, name):
        ...

    @classmethod
    def names(cls):
        ...

    @classmethod
    def clear(cls):
        ...

    @classmethod
    @contextmanager
    def isolated(cls):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert raises(TypeError, Registry)
Registry.clear()
assert Registry.names() == []
assert Registry.register("a", 1) is None
assert Registry.get("a") == 1 and Registry.names() == ["a"]
assert raises(KeyError, Registry.register, "a", 2) and Registry.get("a") == 1
assert raises(KeyError, Registry.get, "zzz")
assert raises(ValueError, Registry.register, "", 1) and raises(ValueError, Registry.register, "  ", 1) and raises(ValueError, Registry.register, 5, 1) and raises(ValueError, Registry.register, None, 1)
with Registry.isolated():
    Registry.register("b", 2)
    assert Registry.names() == ["a", "b"] and Registry.get("b") == 2
assert Registry.names() == ["a"] and raises(KeyError, Registry.get, "b")
try:
    with Registry.isolated():
        Registry.register("c", 3)
        raise RuntimeError("boom")
except RuntimeError:
    survived = True
else:
    survived = False
assert survived is True and Registry.names() == ["a"]
with Registry.isolated():
    Registry.register("m", 1)
    with Registry.isolated():
        Registry.register("n", 2)
        assert Registry.names() == ["a", "m", "n"]
    assert Registry.names() == ["a", "m"]
assert Registry.names() == ["a"]
with Registry.isolated():
    Registry.clear()
    assert Registry.names() == []
    Registry.register("only", 0)
assert Registry.names() == ["a"] and Registry.get("a") == 1
Registry.register("z", 26)
Registry.register("m", 13)
assert Registry.names() == ["a", "m", "z"]
Registry.clear()
assert Registry.names() == []
Registry.register("keep", 1)
with Registry.isolated() as shown:
    assert shown is None
assert Registry.names() == ["keep"]
Registry.clear()''',
    solution=r'''from contextlib import contextmanager


class Registry:
    _items = {}

    def __init__(self):
        raise TypeError("Registry is a static class and cannot be instantiated")

    @classmethod
    def register(cls, name, item):
        if type(name) is not str or not name.strip():
            raise ValueError("name must be a non-empty string")
        if name in cls._items:
            raise KeyError(name)
        cls._items[name] = item

    @classmethod
    def get(cls, name):
        return cls._items[name]

    @classmethod
    def names(cls):
        return sorted(cls._items)

    @classmethod
    def clear(cls):
        cls._items.clear()

    @classmethod
    @contextmanager
    def isolated(cls):
        saved = dict(cls._items)
        try:
            yield
        finally:
            cls._items.clear()
            cls._items.update(saved)''',
    explanation=r'''The registry is global state by design (`_items` lives on the class), and `isolated()` is the tool that makes that tolerable in tests: it **copies** the dict on the way in and puts the copy back in a `finally`, so the restore also happens when the block raises, and the exception is not swallowed (a `try/finally` has no `except`). Each nested block saves and restores its own copy.

Restoring with `clear()` and `update()` (instead of rebinding `_items`) matters: other code might already hold a reference to the same dict. Note what is *not* here: nobody calls `Registry()`, which is what "static class" means in Python.''',
    hints=[
        r'''Make a copy of the dict before `yield` and restore it in a `finally`.''',
        r'''Restore in place (`clear()` then `update(saved)`) so every reference to the dict stays valid.''',
        r'''`__init__` can just raise `TypeError`.''',
    ],
),
]
