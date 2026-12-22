# LLD 25.26 (Dependency Injection and Inversion of Control): a container with lifetimes and cycle detection, an auto-wiring builder, and a rate limiter whose clock is injected.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-26-dependency-injection.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/26-dependency-injection-and-inversion-of-control/README.md'

PROBLEMS = [
P(
    slug='di-container-lifetimes-cycles', title='DI Container: Singletons, Transients and Cycles', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a tiny container that builds objects on demand from factories, caches the singletons and reports a dependency cycle by name.',
    related=[
        {'slug': 'lifetime-container', 'why': 'Another container, focused on lifetimes only.'},
        {'slug': 'order-processor-di', 'why': 'The hand-written wiring a container replaces.'},
    ],
    statement=r'''Write `Container`, a composition root you can ask for parts by name.

- `register(name, factory, singleton=False)`: `name` must be a non-empty `str` (`ValueError` otherwise); `factory` must be callable (`TypeError` otherwise); registering a name twice raises `ValueError`. Registering **never calls** the factory, and a factory may depend on names registered later.
- `resolve(name)`: calls `factory(container)` and returns the result, so a factory asks the container for its own parts with `c.resolve("other")`. An unknown name raises `KeyError`.
- A **transient** (the default) is built again on every `resolve`. A **singleton** (`singleton=True`) is built once and the same object, even `None`, is returned afterwards. If a singleton's factory raises, nothing is cached and the error reaches the caller.
- A dependency cycle raises `ValueError` with the path, starting at the repeated name: `"cycle: a -> b -> a"`. After any failure the container must still work: resolving something else, or the same name again, behaves as if the failed call never happened.

**Examples**

```python
c = Container()
c.register("config", lambda c: {"db": "x"}, singleton=True)
c.register("repo", lambda c: [c.resolve("config")])
c.resolve("repo")[0] is c.resolve("repo")[0]   # True: one shared config
```''',
    starter=r'''class Container:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

c = Container()
c.register("config", lambda c: {"db": "x"}, singleton=True)
c.register("repo", lambda c: [c.resolve("config")])
r1, r2 = c.resolve("repo"), c.resolve("repo")
assert r1 is not r2 and r1[0] is r2[0] and r1[0] == {"db": "x"}

built = []
c2 = Container()
c2.register("late", lambda c: built.append("late") or "L")
c2.register("needs_later", lambda c: c.resolve("later") + "!")
c2.register("later", lambda c: "hello")
assert built == [] and c2.resolve("needs_later") == "hello!"

calls = []
c3 = Container()
c3.register("t", lambda c: calls.append("t") or object())
c3.register("s", lambda c: calls.append("s") or object(), singleton=True)
assert c3.resolve("t") is not c3.resolve("t") and c3.resolve("s") is c3.resolve("s") and c3.resolve("s") is c3.resolve("s")
assert calls.count("t") == 2 and calls.count("s") == 1

nothing = []
c4 = Container()
c4.register("n", lambda c: nothing.append(1), singleton=True)
assert c4.resolve("n") is None and c4.resolve("n") is None and len(nothing) == 1

seen = []
c5 = Container()
c5.register("x", lambda k: seen.append(k) or 1)
c5.resolve("x")
assert seen[0] is c5

c6 = Container()
assert raises(KeyError, c6.resolve, "nope")
c6.register("needs_missing", lambda c: c.resolve("missing"))
assert raises(KeyError, c6.resolve, "needs_missing")

state = {"fail": True}
def flaky(c):
    if state["fail"]:
        raise RuntimeError("down")
    return "up"
c7 = Container()
c7.register("svc", flaky, singleton=True)
assert raises(RuntimeError, c7.resolve, "svc")
state["fail"] = False
assert c7.resolve("svc") == "up"

c8 = Container()
c8.register("a", lambda c: c.resolve("b"))
c8.register("b", lambda c: c.resolve("c"))
c8.register("c", lambda c: c.resolve("a"))
c8.register("self", lambda c: c.resolve("self"))
c8.register("entry", lambda c: c.resolve("b"))
c8.register("ok", lambda c: "fine")
for name, msg in (("a", "cycle: a -> b -> c -> a"), ("b", "cycle: b -> c -> a -> b"), ("self", "cycle: self -> self"), ("entry", "cycle: b -> c -> a -> b"), ("a", "cycle: a -> b -> c -> a")):
    try:
        c8.resolve(name)
        raise AssertionError("no error")
    except ValueError as error:
        assert str(error) == msg, str(error)
assert c8.resolve("ok") == "fine"

c9 = Container()
c9.register("base", lambda c: "b", singleton=True)
c9.register("l", lambda c: c.resolve("base") + "l")
c9.register("r", lambda c: c.resolve("base") + "r")
c9.register("top", lambda c: c.resolve("l") + c.resolve("r"))
assert c9.resolve("top") == "blbr"

assert raises(ValueError, Container().register, "", lambda c: 1)
assert raises(ValueError, Container().register, 5, lambda c: 1)
assert raises(ValueError, Container().register, None, lambda c: 1)
assert raises(TypeError, Container().register, "a", "not callable")
assert raises(TypeError, Container().register, "a", None)
dup = Container()
dup.register("a", lambda c: 1)
assert raises(ValueError, dup.register, "a", lambda c: 2) and dup.resolve("a") == 1''',
    solution=r'''class Container:
    def __init__(self):
        self._factories = {}
        self._cache = {}
        self._stack = []

    def register(self, name, factory, singleton=False):
        if type(name) is not str or not name:
            raise ValueError("name must be a non-empty string")
        if not callable(factory):
            raise TypeError("factory must be callable")
        if name in self._factories:
            raise ValueError("already registered: " + name)
        self._factories[name] = (factory, bool(singleton))

    def resolve(self, name):
        if name in self._cache:
            return self._cache[name]
        if name not in self._factories:
            raise KeyError(name)
        if name in self._stack:
            start = self._stack.index(name)
            raise ValueError("cycle: " + " -> ".join(self._stack[start:] + [name]))
        factory, singleton = self._factories[name]
        self._stack.append(name)
        try:
            value = factory(self)
        finally:
            self._stack.pop()
        if singleton:
            self._cache[name] = value
        return value''',
    explanation=r'''The container is the **composition root** in miniature: every class stays ignorant of how its parts are built, and only the factories passed to `register` know. Factories receive the container, so a part can ask for its own collaborators without any global lookup.

Two details are the whole difficulty. Cycle detection needs the **current resolution path** (a stack), not a set of everything ever resolved, otherwise two parts that merely share a dependency (the diamond in the test) would look circular. And the stack must be popped in a `finally`, otherwise one failed `resolve` leaves names behind and the next call reports a cycle that is not there. Caching only after the factory returns keeps a failed singleton from being remembered.''',
    hints=[
        r'''Keep a list of the names being resolved right now; a name that is already in it is a cycle.''',
        r'''Pop the name from that list in a `finally` block so a failure leaves the container clean.''',
        r'''Test `name in cache`, not the cached value: a singleton may be `None`.''',
    ],
),
P(
    slug='di-autowire-by-annotation', title='DI: Build a Class From the Types in Its Constructor', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write build(cls, providers): read the annotated constructor parameters, build what each one needs, and report missing providers and cycles by name.',
    related=[
        {'slug': 'di-container-lifetimes-cycles', 'why': 'A container that wires by name instead of by type.'},
        {'slug': 'constructor-injection-billing', 'why': 'The kind of class this function builds.'},
    ],
    statement=r'''Write `build(cls, providers)` that creates an instance of `cls` by looking at the **annotations** of its `__init__` parameters (use `inspect.signature(cls.__init__)`).

`providers` is a dict from a type to either a **class** (build that class, recursively, fresh each time) or an **instance** (use it as it is, so it is shared).

For every parameter after `self` (ignore `*args` and `**kwargs`), pass it by keyword:

- annotated, and the annotation is a key of `providers`: use that provider;
- annotated, not in `providers`, but it has a default: leave it out so the default applies;
- annotated, not in `providers`, no default: `ValueError("no provider for Db (needed by Repo)")` with the annotation's and the class's `__name__`;
- not annotated and no default: `TypeError("Repo.db has no type annotation")` (`Class.parameter`); not annotated with a default: leave it out.

A class without its own `__init__` is just `cls()`. If building needs the class that is already being built, raise `ValueError("cycle: A -> B -> A")` (class names, starting at the repeated class). Two parts that share one dependency are **not** a cycle. `cls` must be a class and `providers` a `dict`, else `TypeError`.''',
    starter=r'''import inspect


def build(cls, providers):
    pass''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Clock:
    pass

class FakeClock(Clock):
    pass

class Db:
    pass

class Repo:
    def __init__(self, db: Db):
        self.db = db

class Cache:
    def __init__(self, db: Db):
        self.db = db

class Service:
    def __init__(self, repo: Repo, clock: Clock, retries: int = 3):
        self.repo, self.clock, self.retries = repo, clock, retries

class Both:
    def __init__(self, repo: Repo, cache: Cache):
        self.repo, self.cache = repo, cache

providers = {Clock: FakeClock, Db: Db, Repo: Repo}
s = build(Service, providers)
assert type(s) is Service and type(s.clock) is FakeClock and type(s.repo) is Repo and type(s.repo.db) is Db and s.retries == 3
assert build(Service, providers).repo is not s.repo and build(Service, providers).repo.db is not s.repo.db

fixed = FakeClock()
s2 = build(Service, {Clock: fixed, Db: Db, Repo: Repo, int: 7})
assert s2.clock is fixed and build(Service, {Clock: fixed, Db: Db, Repo: Repo}).clock is fixed and s2.retries == 7

b = build(Both, {Db: Db, Repo: Repo, Cache: Cache})
assert type(b.repo.db) is Db and type(b.cache.db) is Db

shared_db = Db()
b2 = build(Both, {Db: shared_db, Repo: Repo, Cache: Cache})
assert b2.repo.db is shared_db and b2.cache.db is shared_db

assert type(build(Db, {})) is Db
assert build(Db, {}) is not build(Db, {})

for target, prov, msg in ((Repo, {}, "no provider for Db (needed by Repo)"), (Service, {Clock: fixed}, "no provider for Repo (needed by Service)"), (Service, {Repo: Repo, Db: Db}, "no provider for Clock (needed by Service)")):
    try:
        build(target, prov)
        raise AssertionError("no error")
    except ValueError as error:
        assert str(error) == msg, str(error)

class Loose:
    def __init__(self, db):
        self.db = db

class LooseDefault:
    def __init__(self, n=5):
        self.n = n

class Kw:
    def __init__(self, db: Db, flag: bool = False, *, clock: Clock):
        self.db, self.flag, self.clock = db, flag, clock

class Stars:
    def __init__(self, db: Db, *args, **kwargs):
        self.db, self.args, self.kwargs = db, args, kwargs

try:
    build(Loose, {Db: Db})
    raise AssertionError("no error")
except TypeError as error:
    assert str(error) == "Loose.db has no type annotation", str(error)
assert build(LooseDefault, {}).n == 5
kw = build(Kw, {Db: Db, Clock: FakeClock})
assert type(kw.db) is Db and kw.flag is False and type(kw.clock) is FakeClock
st = build(Stars, {Db: Db})
assert type(st.db) is Db and st.args == () and st.kwargs == {}

class A:
    pass

class B:
    pass

def a_init(self, b):
    self.b = b

def b_init(self, a):
    self.a = a

a_init.__annotations__ = {"b": B}
b_init.__annotations__ = {"a": A}
A.__init__ = a_init
B.__init__ = b_init
for start, msg in ((A, "cycle: A -> B -> A"), (B, "cycle: B -> A -> B")):
    try:
        build(start, {A: A, B: B})
        raise AssertionError("no error")
    except ValueError as error:
        assert str(error) == msg, str(error)
try:
    build(Service, {Clock: A, Db: Db, Repo: Repo, A: A, B: B})
    raise AssertionError("no error")
except ValueError as error:
    assert str(error) == "cycle: A -> B -> A", str(error)

assert raises(TypeError, build, "Repo", {Db: Db}) and raises(TypeError, build, Repo(Db()), {Db: Db}) and raises(TypeError, build, None, {})
assert raises(TypeError, build, Db, None) and raises(TypeError, build, Db, [Db])''',
    solution=r'''import inspect


def build(cls, providers, _path=()):
    if not isinstance(cls, type):
        raise TypeError("cls must be a class")
    if not isinstance(providers, dict):
        raise TypeError("providers must be a dict")
    if cls in _path:
        names = [c.__name__ for c in _path[_path.index(cls):]] + [cls.__name__]
        raise ValueError("cycle: " + " -> ".join(names))
    path = _path + (cls,)
    if cls.__init__ is object.__init__:
        return cls()
    empty = inspect.Parameter.empty
    kwargs = {}
    for param in list(inspect.signature(cls.__init__).parameters.values())[1:]:
        if param.kind in (inspect.Parameter.VAR_POSITIONAL, inspect.Parameter.VAR_KEYWORD):
            continue
        wanted = param.annotation
        if wanted is empty:
            if param.default is empty:
                raise TypeError(cls.__name__ + "." + param.name + " has no type annotation")
            continue
        if wanted in providers:
            target = providers[wanted]
            kwargs[param.name] = build(target, providers, path) if isinstance(target, type) else target
        elif param.default is empty:
            raise ValueError("no provider for " + wanted.__name__ + " (needed by " + cls.__name__ + ")")
    return cls(**kwargs)''',
    explanation=r'''This is what a framework container does after you register types: it reads the constructor, so the **signature is the dependency list** and nobody writes wiring code. The function is recursive, and the recursion carries the **path of classes being built**; that tuple is what separates a real cycle (`A -> B -> A`) from a diamond (two parts sharing `Db`), which a global "seen" set would wrongly reject.

Decisions worth saying out loud: a provider that is an instance is shared, a provider that is a class is built fresh (a rough singleton/transient split); a default value is a polite way of saying "optional", so a missing provider only fails when there is no default; and an unannotated parameter is an error because the function has nothing to look up. Frameworks add scopes and open generics on top, but this loop is the core.''',
    hints=[
        r'''Use `inspect.signature(cls.__init__).parameters` and skip the first one (`self`).''',
        r'''Pass the tuple of classes being built down the recursion and check `cls in path` first.''',
        r'''A parameter whose annotation has no provider is only an error when it also has no default.''',
    ],
),
P(
    slug='di-rate-limiter-injected-clock', title='DI: A Rate Limiter You Can Test Without Waiting', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a sliding-window rate limiter that receives its clock as a parameter, so the tests move time by hand.',
    related=[
        {'slug': 'static-injected-clock', 'why': 'The same idea: time comes in through the constructor.'},
        {'slug': 'lld-testable-order-service', 'why': 'Making a hard-wired service injectable.'},
    ],
    statement=r'''Write `RateLimiter(clock, limit, window)`.

- `clock` is a callable returning the current time as a number (a `TypeError` if it is not callable); `limit` and `window` must be `int` greater than 0 (`ValueError`; `bool` is not accepted). The limiter never reads real time: it only calls `clock()`, and only inside `allow` and `remaining`.
- `allow(key)`: `key` must be a non-empty `str` (`ValueError`). Look at `now = clock()`. Requests made at a time `t` with `t <= now - window` no longer count. If fewer than `limit` requests still count for this key, record `now` and return `True`; otherwise return `False` and record nothing (a refused request does not extend the wait).
- `remaining(key)`: how many more requests the key could make right now (`limit` minus the ones that still count). It records nothing.
- Keys are independent of each other.

**Example**

```python
now = [0]
rl = RateLimiter(lambda: now[0], 2, 10)
rl.allow("u"), rl.allow("u"), rl.allow("u")   # True, True, False
now[0] = 10
rl.allow("u")                                  # True: the request at t=0 has aged out
```''',
    starter=r'''class RateLimiter:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

now = [0]
rl = RateLimiter(lambda: now[0], 2, 10)
assert [rl.allow("u"), rl.allow("u"), rl.allow("u")] == [True, True, False]
now[0] = 9
assert rl.allow("u") is False
now[0] = 10
assert [rl.allow("u"), rl.allow("u"), rl.allow("u")] == [True, True, False]
now[0] = 19
assert rl.allow("u") is False
now[0] = 20
assert rl.allow("u") is True

now[0] = 0
rl2 = RateLimiter(lambda: now[0], 1, 5)
assert rl2.allow("a") is True and rl2.allow("b") is True
now[0] = 4
assert rl2.allow("a") is False and rl2.allow("b") is False
now[0] = 5
assert rl2.allow("a") is True and rl2.allow("b") is True

now[0] = 0
rl3 = RateLimiter(lambda: now[0], 1, 10)
assert rl3.allow("k") is True
now[0] = 5
assert rl3.allow("k") is False
now[0] = 10
assert rl3.allow("k") is True

now[0] = 100
rl4 = RateLimiter(lambda: now[0], 3, 60)
assert rl4.remaining("x") == 3
rl4.allow("x")
assert rl4.remaining("x") == 2 and rl4.remaining("x") == 2 and rl4.remaining("y") == 3
now[0] = 130
rl4.allow("x")
rl4.allow("x")
assert rl4.remaining("x") == 0
now[0] = 160
assert rl4.remaining("x") == 1
now[0] = 190
assert rl4.remaining("x") == 3

calls = []
def counting():
    calls.append(1)
    return 0
rl5 = RateLimiter(counting, 1, 1)
assert calls == []
rl5.allow("a")
assert len(calls) == 1
rl5.remaining("a")
assert len(calls) == 2

rl6 = RateLimiter(lambda: 0.5, 1, 1)
assert rl6.allow("a") is True and rl6.allow("a") is False

assert raises(TypeError, RateLimiter, 5, 1, 1) and raises(TypeError, RateLimiter, None, 1, 1)
for bad in (0, -1, 1.5, "2", None, True):
    assert raises(ValueError, RateLimiter, lambda: 0, bad, 1), bad
    assert raises(ValueError, RateLimiter, lambda: 0, 1, bad), bad
r = RateLimiter(lambda: 0, 1, 1)
for bad in ("", 5, None, ("a",)):
    assert raises(ValueError, r.allow, bad), bad
    assert raises(ValueError, r.remaining, bad), bad''',
    solution=r'''class RateLimiter:
    def __init__(self, clock, limit, window):
        if not callable(clock):
            raise TypeError("clock must be callable")
        for value in (limit, window):
            if type(value) is not int or value <= 0:
                raise ValueError("limit and window must be positive integers")
        self._clock = clock
        self._limit = limit
        self._window = window
        self._seen = {}

    def _live(self, key):
        if type(key) is not str or not key:
            raise ValueError("key must be a non-empty string")
        now = self._clock()
        live = [t for t in self._seen.get(key, []) if t > now - self._window]
        self._seen[key] = live
        return now, live

    def allow(self, key):
        now, live = self._live(key)
        if len(live) >= self._limit:
            return False
        live.append(now)
        return True

    def remaining(self, key):
        return self._limit - len(self._live(key)[1])''',
    explanation=r'''The limiter has one dependency that makes it hard to test: **time**. If it called `time.time()` itself, every test would need `sleep`, or would be flaky on a slow machine. Taking `clock` as a constructor argument is dependency injection in its smallest form, and it is also inversion of control: the test, not the class, decides what "now" is.

The behaviour to get exactly right is the edge of the window. A request made at `t` stops counting when `now - window >= t`, which is why the test moves the clock to exactly 10 and expects a fresh request to pass. The other trap is recording refused requests: if a refused call were stored, a client that keeps retrying would never recover. The injected clock lets all of this be checked in microseconds.''',
    hints=[
        r'''Keep a list of accepted timestamps per key and drop the ones with `t <= now - window` before counting.''',
        r'''Call `clock()` once per `allow` or `remaining`, never in the constructor.''',
        r'''Only append `now` when the request is accepted.''',
    ],
),
]
