# LLD 40.3 (C# interfaces, async and DI): the Python version of a fake behind an interface, of a tiny DI container with lifetimes, and of cooperative cancellation (no async needed).
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-40-03-interfaces-async-and-di.py
LECTURE = 'lld/40-csharp-basics-step-by-step/03-interfaces-async-and-di/README.md'

PROBLEMS = [
P(
    slug='csharp40-fake-gateway', title='C# Interface and Fake in Python: A Payment Service You Can Test', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='The Python version of IPaymentGateway with a constructor-injected service and a FakeGateway that records calls and plays scripted answers.',
    related=[
        {'slug': 'static-injected-clock', 'why': 'Another dependency passed in so a test can control it.'},
        {'slug': 'lld-order-state-machine', 'why': 'The order lifecycle that a payment service feeds.'},
    ],
    statement=r'''This is the **Python version** of the C# design from the lecture: `interface IPaymentGateway { bool Charge(string orderId, long cents); }`, a `PaymentService` that receives the gateway through its constructor, and a `FakePaymentGateway` used in tests. Python has no `interface` keyword; the contract is simply "an object with a `charge(order_id, cents)` method that returns a bool".

Write two classes.

`FakeGateway(results=())`:

- `charge(order_id, cents)` records the call and returns the next scripted answer from `results` (a list or tuple of bools). When the answers run out it returns `True`.
- `calls` is a **new list** of the `(order_id, cents)` pairs received so far, in order.

`PaymentService(gateway)`:

- `gateway` must have a callable `charge` attribute (`TypeError` otherwise).
- `pay(order_id, cents)` returns a receipt dict `{"order_id": ..., "cents": ..., "ok": ...}`. `order_id` is a non-empty `str`, `cents` an `int` greater than `0` (not `bool`); `TypeError` for a wrong type, `ValueError` for an empty id or `cents <= 0`. A bad call must not reach the gateway.
- `ok` is `True` when the gateway answered `True`, else `False`.
- **Idempotent on success:** paying an `order_id` that already succeeded returns an equal receipt and does **not** call the gateway again (even with a different amount). A **failed** payment is not remembered, so the same order can be tried again.
- If the gateway raises, the exception goes through to the caller and nothing is remembered.
- Each call returns a **new** dict, so changing a receipt does not change what the service remembers.

**Example**

```python
gw = FakeGateway([False])
svc = PaymentService(gw)
svc.pay("o1", 500)    # {'order_id': 'o1', 'cents': 500, 'ok': False}
svc.pay("o1", 500)    # {'order_id': 'o1', 'cents': 500, 'ok': True}  (second try)
gw.calls              # [('o1', 500), ('o1', 500)]
```''',
    starter=r'''class FakeGateway:
    ...


class PaymentService:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

fake = FakeGateway()
assert fake.calls == [] and fake.charge("a", 5) is True and fake.charge("b", 7) is True and fake.calls == [("a", 5), ("b", 7)]
scripted = FakeGateway([False, True, False])
assert [scripted.charge("x", 1) for _ in range(5)] == [False, True, False, True, True]
assert scripted.calls == [("x", 1)] * 5
copy = fake.calls
copy.append(("hack", 0))
assert fake.calls == [("a", 5), ("b", 7)]
assert FakeGateway((False,)).charge("a", 1) is False
gw = FakeGateway()
svc = PaymentService(gw)
assert svc.pay("o1", 500) == {"order_id": "o1", "cents": 500, "ok": True}
assert gw.calls == [("o1", 500)]
assert svc.pay("o1", 500) == {"order_id": "o1", "cents": 500, "ok": True} and gw.calls == [("o1", 500)]
assert svc.pay("o1", 999) == {"order_id": "o1", "cents": 500, "ok": True} and len(gw.calls) == 1
assert svc.pay("o2", 100)["ok"] is True and gw.calls == [("o1", 500), ("o2", 100)]
brand_new = svc.pay("fresh", 5)
brand_new["ok"] = False
brand_new["cents"] = 99
assert svc.pay("fresh", 5) == {"order_id": "fresh", "cents": 5, "ok": True}
mine = svc.pay("o1", 500)
mine["ok"] = False
mine["cents"] = 1
assert svc.pay("o1", 500) == {"order_id": "o1", "cents": 500, "ok": True}
declining = FakeGateway([False, True])
svc2 = PaymentService(declining)
assert svc2.pay("o9", 300) == {"order_id": "o9", "cents": 300, "ok": False} and declining.calls == [("o9", 300)]
assert svc2.pay("o9", 300) == {"order_id": "o9", "cents": 300, "ok": True} and declining.calls == [("o9", 300), ("o9", 300)]
assert svc2.pay("o9", 300)["ok"] is True and len(declining.calls) == 2
retry = FakeGateway([False, False, True])
svc3 = PaymentService(retry)
assert [svc3.pay("r", 5)["ok"] for _ in range(4)] == [False, False, True, True] and len(retry.calls) == 3
class Exploding:
    def __init__(self):
        self.count = 0
    def charge(self, order_id, cents):
        self.count += 1
        if self.count == 1:
            raise RuntimeError("network down")
        return True
boom = Exploding()
svc4 = PaymentService(boom)
assert raises(RuntimeError, svc4.pay, "z", 5)
assert svc4.pay("z", 5) == {"order_id": "z", "cents": 5, "ok": True} and boom.count == 2
class Truthy:
    def charge(self, order_id, cents):
        return 1
assert PaymentService(Truthy()).pay("t", 5)["ok"] is True
class Falsy:
    def charge(self, order_id, cents):
        return None
assert PaymentService(Falsy()).pay("t", 5)["ok"] is False
class OtherGateway:
    def charge(self, order_id, cents):
        return True
assert PaymentService(OtherGateway()).pay("w", 1)["ok"] is True
fresh = FakeGateway()
guard = PaymentService(fresh)
for bad in (0, -5):
    assert raises(ValueError, guard.pay, "g", bad), bad
assert raises(ValueError, guard.pay, "", 5)
for bad in ("5", 5.0, None, True):
    assert raises(TypeError, guard.pay, "g", bad), bad
for bad in (5, None, ["g"]):
    assert raises(TypeError, guard.pay, bad, 5), bad
assert fresh.calls == []
for bad in (None, 5, "gateway", object()):
    assert raises(TypeError, PaymentService, bad), bad
class NotCallable:
    charge = 5
assert raises(TypeError, PaymentService, NotCallable())''',
    solution=r'''class FakeGateway:
    def __init__(self, results=()):
        self._results = list(results)
        self._calls = []

    def charge(self, order_id, cents):
        self._calls.append((order_id, cents))
        if self._results:
            return self._results.pop(0)
        return True

    @property
    def calls(self):
        return list(self._calls)


class PaymentService:
    def __init__(self, gateway):
        if not callable(getattr(gateway, "charge", None)):
            raise TypeError("gateway needs a charge method")
        self._gateway = gateway
        self._paid = {}

    def pay(self, order_id, cents):
        if type(order_id) is not str or type(cents) is not int:
            raise TypeError("order_id must be a string and cents an int")
        if not order_id or cents <= 0:
            raise ValueError("order_id must not be empty and cents must be positive")
        if order_id in self._paid:
            return dict(self._paid[order_id])
        ok = bool(self._gateway.charge(order_id, cents))
        receipt = {"order_id": order_id, "cents": cents, "ok": ok}
        if ok:
            self._paid[order_id] = receipt
        return dict(receipt)''',
    explanation=r'''The service never says `new StripeGateway()`: it is **handed** something with a `charge` method. That one decision is what makes it testable, because a test hands it `FakeGateway`, scripts the answers (`[False, True]` is "decline once, then accept") and afterwards reads `calls` to prove what the service did and did not send.

The business rule is idempotency, and it has a deliberate asymmetry: a **success** is remembered, so a retried request cannot charge twice; a **failure** is not, or the customer could never pay after a declined card. The check for a bad amount happens before the gateway is touched, so a rejected call leaves `calls` empty, and the receipt is stored and returned as separate dicts so the caller cannot rewrite the service's memory.''',
    hints=[
        r'''`FakeGateway` only needs a list of answers to pop from and a list of calls.''',
        r'''Remember a receipt only when the gateway said yes.''',
        r'''Return `dict(receipt)` so callers get a copy.''',
    ],
),
P(
    slug='csharp40-di-container', title='C# DI in Python: A Tiny Container With Lifetimes', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='The Python version of AddTransient, AddScoped and AddSingleton: register factories, resolve their dependencies, cache by lifetime and reject cycles and captive dependencies.',
    related=[
        {'slug': 'lifetime-container', 'why': 'Another small container with lifetimes.'},
        {'slug': 'csharp40-fake-gateway', 'why': 'The injected-dependency idea this container automates.'},
    ],
    statement=r'''This is the **Python version** of the ASP.NET Core container from the lecture: `services.AddTransient`, `AddScoped` and `AddSingleton`, `provider.GetRequiredService<T>()` and `CreateScope()`. Names are strings here instead of types.

Write `Container`:

- `register(name, factory, deps=(), lifetime="transient")`: `name` is a non-empty `str`, `factory` a callable, `deps` a list or tuple of names, `lifetime` one of `"transient"`, `"scoped"`, `"singleton"`. A wrong type raises `TypeError`; an empty name, a bad lifetime or a name that is **already registered** raises `ValueError`.
- `resolve(name)` builds the service: it resolves every dependency (in order) and calls `factory(*resolved_deps)`. An unknown name (also a missing dependency) raises `KeyError`.
- `create_scope()` returns a scope with its own `resolve(name)` that works the same way.

Lifetimes:

- **transient**: a new object on every resolve (also for a dependency).
- **singleton**: one object for the whole container, shared by all scopes. The factory runs once.
- **scoped**: one object per scope. Resolving a scoped service directly on the container (outside a scope) raises `ValueError`.
- A **singleton** must never depend, directly or through other services, on a **scoped** service (a captive dependency): resolving such a singleton raises `ValueError`, in a scope or not.
- A dependency cycle (`a` needs `b`, `b` needs `a`) raises `ValueError` when resolved.

**Example**

```python
c = Container()
c.register("config", lambda: {"url": "db"}, lifetime="singleton")
c.register("repo", lambda cfg: ("repo", cfg["url"]), deps=["config"])
c.resolve("repo")    # ('repo', 'db')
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
c.register("config", lambda: {"url": "db"}, lifetime="singleton")
c.register("repo", lambda cfg: ("repo", cfg["url"]), deps=["config"])
assert c.resolve("repo") == ("repo", "db")
assert c.resolve("config") is c.resolve("config")
class Thing:
    count = 0
    def __init__(self, *deps):
        Thing.count += 1
        self.deps = deps
c2 = Container()
c2.register("t", Thing)
assert c2.resolve("t") is not c2.resolve("t") and Thing.count == 2
Thing.count = 0
c3 = Container()
c3.register("s", Thing, lifetime="singleton")
a, b = c3.resolve("s"), c3.resolve("s")
assert a is b and Thing.count == 1
s1, s2 = c3.create_scope(), c3.create_scope()
assert s1.resolve("s") is a and s2.resolve("s") is a and Thing.count == 1
c4 = Container()
c4.register("sc", Thing, lifetime="scoped")
assert raises(ValueError, c4.resolve, "sc")
one, two = c4.create_scope(), c4.create_scope()
x1, x2 = one.resolve("sc"), one.resolve("sc")
assert x1 is x2 and two.resolve("sc") is not x1 and two.resolve("sc") is two.resolve("sc")
c5 = Container()
c5.register("t", Thing, lifetime="transient")
sc = c5.create_scope()
assert sc.resolve("t") is not sc.resolve("t")
order = []
c6 = Container()
c6.register("a", lambda: order.append("a") or "A")
c6.register("b", lambda: order.append("b") or "B")
c6.register("top", lambda *deps: deps, deps=("b", "a"))
assert c6.resolve("top") == ("B", "A") and order == ["b", "a"]
c7 = Container()
c7.register("a", lambda b: ("a", b), deps=["b"])
c7.register("b", lambda a: ("b", a), deps=["a"])
assert raises(ValueError, c7.resolve, "a") and raises(ValueError, c7.resolve, "b")
c8 = Container()
c8.register("a", lambda b: 1, deps=["b"])
c8.register("b", lambda c: 1, deps=["c"])
c8.register("c", lambda a: 1, deps=["a"])
assert raises(ValueError, c8.resolve, "a") and raises(ValueError, c8.create_scope().resolve, "c")
c9 = Container()
c9.register("self", lambda me: 1, deps=["me"])
c9.register("me", lambda x: 1, deps=["self"])
assert raises(ValueError, c9.resolve, "self")
names = ["a"]
listed = Container()
listed.register("a", lambda: 1)
listed.register("b", lambda a: a + 1, deps=names)
names.append("zzz")
assert listed.resolve("b") == 2
nested = Container()
nested.register("db", Thing, lifetime="scoped")
nested.register("uow", lambda db: ("uow", db), deps=["db"], lifetime="scoped")
ns = nested.create_scope()
assert ns.resolve("uow")[1] is ns.resolve("db") and ns.resolve("uow") is ns.resolve("uow")
diamond = Container()
diamond.register("base", Thing, lifetime="singleton")
diamond.register("left", lambda b: ("L", b), deps=["base"])
diamond.register("right", lambda b: ("R", b), deps=["base"])
diamond.register("top", lambda l, r: (l, r), deps=["left", "right"])
top = diamond.resolve("top")
assert top[0][1] is top[1][1]
share = Container()
share.register("db", Thing, lifetime="scoped")
share.register("uow", lambda db: ("uow", db), deps=["db"])
share.register("svc", lambda db, uow: (db, uow), deps=["db", "uow"])
scope = share.create_scope()
got = scope.resolve("svc")
assert got[0] is got[1][1] and got[0] is scope.resolve("db")
other = share.create_scope().resolve("svc")
assert other[0] is not got[0]
assert raises(ValueError, share.resolve, "svc") and raises(ValueError, share.resolve, "uow")
captive = Container()
captive.register("db", Thing, lifetime="scoped")
captive.register("cache", lambda db: ("cache", db), deps=["db"], lifetime="singleton")
assert raises(ValueError, captive.resolve, "cache") and raises(ValueError, captive.create_scope().resolve, "cache")
deep = Container()
deep.register("db", Thing, lifetime="scoped")
deep.register("mid", lambda db: db, deps=["db"])
deep.register("top", lambda mid: mid, deps=["mid"], lifetime="singleton")
assert raises(ValueError, deep.create_scope().resolve, "top")
ok_chain = Container()
ok_chain.register("cfg", dict, lifetime="singleton")
ok_chain.register("db", lambda cfg: ("db", cfg), deps=["cfg"], lifetime="scoped")
ok_chain.register("handler", lambda db: db, deps=["db"])
s = ok_chain.create_scope()
assert s.resolve("handler") is s.resolve("db")
Thing.count = 0
failing = Container()
failing.register("shared", Thing, lifetime="singleton")
failing.register("bad", lambda shared, ghost: 1, deps=["shared", "ghost"])
assert raises(KeyError, failing.resolve, "bad")
assert raises(KeyError, failing.resolve, "nope") and raises(KeyError, failing.create_scope().resolve, "nope")
assert Thing.count == 1 and failing.resolve("shared") is failing.resolve("shared") and Thing.count == 1
late = Container()
late.register("a", lambda b: b, deps=["b"])
assert raises(KeyError, late.resolve, "a")
late.register("b", lambda: 5)
assert late.resolve("a") == 5
dup = Container()
dup.register("x", lambda: 1)
assert raises(ValueError, dup.register, "x", lambda: 2) and dup.resolve("x") == 1
assert raises(ValueError, Container().register, "", lambda: 1)
for bad in (5, None, ["x"]):
    assert raises(TypeError, Container().register, bad, lambda: 1), bad
for bad in (None, 5, "f"):
    assert raises(TypeError, Container().register, "x", bad), bad
for bad in ("forever", "", "Singleton"):
    assert raises(ValueError, Container().register, "x", lambda: 1, (), bad), bad
for bad in (None, 5):
    assert raises(TypeError, Container().register, "x", lambda: 1, (), bad), bad
for bad in ("a", 5, None, {"a": 1}):
    assert raises(TypeError, Container().register, "x", lambda: 1, bad), bad
assert raises(TypeError, Container().register, "x", lambda a: 1, [5])
tup = Container()
tup.register("a", lambda: 1)
tup.register("b", lambda a: a + 1, deps=("a",))
assert tup.resolve("b") == 2
isolated = Container()
assert raises(KeyError, isolated.resolve, "config")''',
    solution=r'''_LIFETIMES = ("transient", "scoped", "singleton")


class _Registration:
    def __init__(self, factory, deps, lifetime):
        self.factory = factory
        self.deps = deps
        self.lifetime = lifetime


class Container:
    def __init__(self):
        self._registry = {}
        self._singletons = {}

    def register(self, name, factory, deps=(), lifetime="transient"):
        if type(name) is not str or type(lifetime) is not str:
            raise TypeError("name and lifetime must be strings")
        if not callable(factory):
            raise TypeError("factory must be callable")
        if type(deps) not in (list, tuple) or any(type(d) is not str for d in deps):
            raise TypeError("deps must be a list or tuple of names")
        if not name or lifetime not in _LIFETIMES:
            raise ValueError("bad name or lifetime")
        if name in self._registry:
            raise ValueError("already registered: " + name)
        self._registry[name] = _Registration(factory, tuple(deps), lifetime)

    def resolve(self, name):
        return self._build(name, None, ())

    def create_scope(self):
        return _Scope(self)

    def _build(self, name, scope, path):
        if name in path:
            raise ValueError("dependency cycle: " + " -> ".join(path + (name,)))
        reg = self._registry[name]
        if reg.lifetime == "singleton":
            if name not in self._singletons:
                args = [self._build(d, None, path + (name,)) for d in reg.deps]
                self._singletons[name] = reg.factory(*args)
            return self._singletons[name]
        if reg.lifetime == "scoped":
            if scope is None:
                raise ValueError(name + " is scoped and needs a scope")
            if name not in scope.cache:
                args = [self._build(d, scope, path + (name,)) for d in reg.deps]
                scope.cache[name] = reg.factory(*args)
            return scope.cache[name]
        args = [self._build(d, scope, path + (name,)) for d in reg.deps]
        return reg.factory(*args)


class _Scope:
    def __init__(self, container):
        self._container = container
        self.cache = {}

    def resolve(self, name):
        return self._container._build(name, self, ())''',
    explanation=r'''The container is one recursive function, `_build(name, scope, path)`. It looks up the registration, resolves each dependency first, and then calls the factory with the results, the same order a C# constructor receives its parameters. The lifetime only decides **where the result is cached**: nowhere (transient), in the container (singleton), or in the scope (scoped).

Two rules are the point of the exercise. A **cycle** is found by carrying the path of names being built and failing when a name repeats, which is much better than a `RecursionError` ten thousand frames later. A **captive dependency** is prevented by one detail: a singleton's own dependencies are built with `scope=None`, so a scoped service anywhere below it has no scope to live in and the build fails. That is the same idea as the `InvalidOperationException` ASP.NET Core raises when scope validation is on.''',
    hints=[
        r'''Write one recursive function that builds a name and carries the path of names being built.''',
        r'''Cache singletons in the container and scoped objects in the scope.''',
        r'''Build a singleton's dependencies without a scope.''',
    ],
),
P(
    slug='csharp40-cancellation-token', title='C# CancellationToken in Python: Stop a Batch Between Items', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='The Python version of a CancellationTokenSource, a token, a linked source and a batch loop that checks the token before each item and reports what it finished.',
    related=[
        {'slug': 'lld-cooperative-event-loop', 'why': 'Another small cooperative scheduler.'},
        {'slug': 'csharp40-fake-gateway', 'why': 'Another piece of the same lecture.'},
    ],
    statement=r'''This is the **Python version** of the C# idea that long work takes a `CancellationToken`, checks it at safe points, and throws `OperationCanceledException` when someone asked it to stop. It needs no `async`: the same cooperative idea works in a plain loop.

Write:

- `OperationCancelled(done=None)`, an `Exception` with an attribute `done`: a **new list** (a copy of the argument, or `[]`).
- `CancellationSource()` with `token`, `is_cancelled` and `cancel()`. `cancel()` may be called any number of times. Every call to `.token` returns the same token object.
- `CancellationToken` (you get it from a source) with `is_cancelled` and `throw_if_cancelled()`, which raises `OperationCancelled()` when the token is cancelled and returns `None` otherwise.
- `CancellationSource.linked(*tokens)` (a class method) returns a new source whose token counts as cancelled when **its own** `cancel()` was called **or** when **any** of the given tokens is cancelled. Cancelling the linked source does not cancel the given tokens. Each argument must be a `CancellationToken` (`TypeError`). With no tokens it behaves like a normal source.
- `process(items, handler, token=None)`: for each item of the iterable `items`, first check the token, then call `handler(item)` and collect the result. Return the list of results. If the token is cancelled **before** an item, raise `OperationCancelled` whose `done` is the results collected so far; the handler is not called for that item or later ones. A handler that cancels the source during an item still finishes that item. A cancel during the **last** item is not an error: the full list is returned. `token=None` means "never cancelled". `handler` must be callable and `token` a `CancellationToken` or `None` (`TypeError`).

**Example**

```python
src = CancellationSource()
def work(x):
    if x == 2:
        src.cancel()
    return x * 10
process([1, 2, 3], work, src.token)    # OperationCancelled, done == [10, 20]
```''',
    starter=r'''class OperationCancelled(Exception):
    ...


class CancellationToken:
    ...


class CancellationSource:
    ...


def process(items, handler, token=None):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

assert issubclass(OperationCancelled, Exception) and OperationCancelled().done == [] and OperationCancelled([1, 2]).done == [1, 2]
seed = [1]
oc = OperationCancelled(seed)
seed.append(2)
assert oc.done == [1] and OperationCancelled(None).done == []
oc.done.append(9)
assert OperationCancelled([1]).done == [1]
src = CancellationSource()
tok = src.token
assert isinstance(tok, CancellationToken) and src.token is tok
assert src.is_cancelled is False and tok.is_cancelled is False and tok.throw_if_cancelled() is None
src.cancel()
assert src.is_cancelled is True and tok.is_cancelled is True
src.cancel()
assert tok.is_cancelled is True
assert raises(OperationCancelled, tok.throw_if_cancelled)
other = CancellationSource()
assert other.token.is_cancelled is False and other.token is not tok
assert process([1, 2, 3], lambda x: x * 10) == [10, 20, 30] and process([], lambda x: x) == [] and process([1, 2], lambda x: x, None) == [1, 2]
live = CancellationSource()
assert process([1, 2, 3], lambda x: x + 1, live.token) == [2, 3, 4]
stopper = CancellationSource()
def work(x):
    if x == 2:
        stopper.cancel()
    return x * 10
try:
    process([1, 2, 3, 4], work, stopper.token)
    raise AssertionError("not cancelled")
except OperationCancelled as error:
    assert error.done == [10, 20]
last = CancellationSource()
def work_last(x):
    if x == 3:
        last.cancel()
    return x
assert process([1, 2, 3], work_last, last.token) == [1, 2, 3] and last.is_cancelled
already = CancellationSource()
already.cancel()
calls = []
try:
    process([1, 2, 3], lambda x: calls.append(x), already.token)
    raise AssertionError("not cancelled")
except OperationCancelled as error:
    assert error.done == [] and calls == []
assert process([], lambda x: x, already.token) == []
seen = []
once = CancellationSource()
def count_calls(x):
    seen.append(x)
    if len(seen) == 1:
        once.cancel()
    return len(seen)
assert raises(OperationCancelled, process, iter([5, 6, 7]), count_calls, once.token) and seen == [5]
def gen():
    yield 1
    yield 2
assert process(gen(), lambda x: x * 2) == [2, 4]
parent = CancellationSource()
child = CancellationSource.linked(parent.token)
assert child.token.is_cancelled is False and child.is_cancelled is False
parent.cancel()
assert child.is_cancelled is True and child.token.is_cancelled is True and raises(OperationCancelled, child.token.throw_if_cancelled)
p1, p2 = CancellationSource(), CancellationSource()
both = CancellationSource.linked(p1.token, p2.token)
assert both.token.is_cancelled is False
p2.cancel()
assert both.token.is_cancelled is True and p1.token.is_cancelled is False
p3 = CancellationSource()
mine = CancellationSource.linked(p3.token)
mine.cancel()
assert mine.token.is_cancelled is True and mine.is_cancelled is True and p3.token.is_cancelled is False and p3.is_cancelled is False
assert CancellationSource.linked().token.is_cancelled is False
alone = CancellationSource.linked()
alone.cancel()
assert alone.token.is_cancelled is True
chain_a = CancellationSource()
chain_b = CancellationSource.linked(chain_a.token)
chain_c = CancellationSource.linked(chain_b.token)
chain_a.cancel()
assert chain_c.token.is_cancelled is True
lk = CancellationSource.linked(parent.token)
try:
    process([1, 2], lambda x: x, lk.token)
    raise AssertionError("not cancelled")
except OperationCancelled as error:
    assert error.done == []
for bad in (None, 5, "t", src, object()):
    assert raises(TypeError, CancellationSource.linked, bad) and raises(TypeError, CancellationSource.linked, tok, bad), bad
for bad in (None, 5, "f"):
    assert raises(TypeError, process, [1], bad) and raises(TypeError, process, [], bad), bad
for bad in (5, "t", src, object()):
    assert raises(TypeError, process, [1], lambda x: x, bad), bad
assert raises(TypeError, process, 5, lambda x: x) and raises(TypeError, process, None, lambda x: x)''',
    solution=r'''class OperationCancelled(Exception):
    def __init__(self, done=None):
        super().__init__("operation cancelled")
        self.done = list(done) if done is not None else []


class CancellationToken:
    def __init__(self, check):
        self._check = check

    @property
    def is_cancelled(self):
        return self._check()

    def throw_if_cancelled(self):
        if self._check():
            raise OperationCancelled()


class CancellationSource:
    def __init__(self, parents=()):
        self._cancelled = False
        self._parents = tuple(parents)
        self._token = CancellationToken(self._is_cancelled)

    def _is_cancelled(self):
        return self._cancelled or any(p.is_cancelled for p in self._parents)

    @property
    def token(self):
        return self._token

    @property
    def is_cancelled(self):
        return self._is_cancelled()

    def cancel(self):
        self._cancelled = True

    @classmethod
    def linked(cls, *tokens):
        if any(type(t) is not CancellationToken for t in tokens):
            raise TypeError("linked needs CancellationToken arguments")
        return cls(tokens)


def process(items, handler, token=None):
    if not callable(handler):
        raise TypeError("handler must be callable")
    if token is not None and type(token) is not CancellationToken:
        raise TypeError("token must be a CancellationToken or None")
    results = []
    for item in items:
        if token is not None and token.is_cancelled:
            raise OperationCancelled(results)
        results.append(handler(item))
    return results''',
    explanation=r'''Cancellation in C# is **cooperative**: nothing kills the work from outside; the work looks at the token at points where stopping is safe. Here the safe point is "between two items", so an item that has started always finishes, and the exception carries `done` so the caller knows exactly how far the batch got. Cancelling during the last item is not an error because there is no later check point, which is also how `foreach` plus `ThrowIfCancellationRequested()` behaves.

The linked source is the tidy part: a token is only a question ("are you cancelled?"), so a linked token asks its own flag **and** its parents' tokens every time, and a chain of three sources needs no extra code. Cancelling the child never reaches back up to the parents, which is why a request-timeout source can cancel a request without cancelling the whole application.''',
    hints=[
        r'''A token only needs a function that answers "cancelled?"; a source supplies it.''',
        r'''A linked source answers true when its own flag is set or any parent token answers true.''',
        r'''In `process`, check the token before each item, and pass a copy of the results so far into the exception.''',
    ],
),
]
