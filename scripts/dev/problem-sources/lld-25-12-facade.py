# LLD 25.12 (Facade): an order facade that undoes what it did when a step fails, a start-up facade that orders services by dependency, and a settings facade over parsing, validation and defaults.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-25-12-facade.py
LECTURE = 'lld/25-design-patterns-one-at-a-time/12-facade/README.md'

PROBLEMS = [
P(
    slug='facade-order-checkout', title='Facade: One place_order Call That Undoes Itself', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Coordinate inventory, payment and shipping behind one call, and release or refund in the right order when a later step fails.',
    related=[
        {'slug': 'lld-smart-home-facade', 'why': 'One call coordinating several devices.'},
        {'slug': 'lld-checkout-discounts', 'why': 'A simple entry point over pluggable parts.'},
    ],
    statement=r'''Three subsystems are given to you (the tests supply fakes):

- `inventory.reserve(sku, qty)` returns `True` or `False`; `inventory.release(sku, qty)` undoes a reservation;
- `payments.charge(customer, cents)` returns `True` (charged) or `False` (declined); `payments.refund(customer, cents)` undoes a charge;
- `shipping.ship(customer, lines)` returns a tracking string, or raises.

Write `OutOfStock` and `PaymentDeclined` (both subclasses of `Exception`) and the facade `OrderFacade(inventory, payments, shipping, prices)`, where `prices` is a dict from sku to a price in cents (an `int` of at least 0, not `bool`). The constructor raises `TypeError` if a subsystem lacks one of the methods above (`reserve` and `release`; `charge` and `refund`; `ship`) and `ValueError` for bad prices.

`place_order(customer, items)`: `customer` is a non-empty `str`; `items` is a non-empty list of `(sku, qty)` tuples, `qty` an `int` of at least 1 (not `bool`), every sku in `prices`, no sku twice. Any violation raises `ValueError` **before any subsystem is called**. Then, in this order:

1. `reserve` each line, in order. If one returns `False`, **release** every line reserved so far, **in reverse order**, and raise `OutOfStock(sku)`.
2. The total is the sum of `price * qty`. `charge(customer, total)`. If it returns `False`, release all reservations in reverse order and raise `PaymentDeclined(customer)`.
3. `ship(customer, lines)` with the lines as a list of `(sku, qty)` tuples. If it raises, `refund(customer, total)`, then release all reservations in reverse order, and let the same exception propagate.
4. On success return `{"tracking": <tracking>, "total": <total>}`.

If `charge` itself raises, release the reservations in reverse order and let it propagate (nothing was charged, so no refund).

**Example**

```python
OrderFacade(inv, pay, ship, {"pen": 150}).place_order("ann", [("pen", 2)])
# {'tracking': 'T-1', 'total': 300}
```''',
    starter=r'''class OutOfStock(Exception):
    pass


class PaymentDeclined(Exception):
    pass


class OrderFacade:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Boom(Exception):
    pass

class World:
    def __init__(self, stock=None, accept=True, charge_error=None, ship_error=None):
        self.log = []
        self.stock = {"pen": 10, "ink": 1, "pad": 5} if stock is None else stock
        self.accept, self.charge_error, self.ship_error = accept, charge_error, ship_error
    def reserve(self, sku, qty):
        self.log.append(("reserve", sku, qty))
        if self.stock.get(sku, 0) >= qty:
            self.stock[sku] -= qty
            return True
        return False
    def release(self, sku, qty):
        self.log.append(("release", sku, qty))
        self.stock[sku] += qty
    def charge(self, customer, cents):
        self.log.append(("charge", customer, cents))
        if self.charge_error:
            raise self.charge_error
        return self.accept
    def refund(self, customer, cents):
        self.log.append(("refund", customer, cents))
    def ship(self, customer, lines):
        self.log.append(("ship", customer, lines))
        if self.ship_error:
            raise self.ship_error
        return "T-%d" % len([e for e in self.log if e[0] == "ship"])

prices = {"pen": 150, "ink": 400, "pad": 0}
def facade(world):
    return OrderFacade(world, world, world, prices)

w = World()
assert facade(w).place_order("ann", [("pen", 2), ("ink", 1)]) == {"tracking": "T-1", "total": 700}
assert w.log == [("reserve", "pen", 2), ("reserve", "ink", 1), ("charge", "ann", 700), ("ship", "ann", [("pen", 2), ("ink", 1)])]
assert w.stock == {"pen": 8, "ink": 0, "pad": 5}
w = World()
assert facade(w).place_order("bob", [("pad", 3)]) == {"tracking": "T-1", "total": 0} and w.log[1] == ("charge", "bob", 0)
w = World()
try:
    facade(w).place_order("ann", [("pen", 2), ("pad", 1), ("ink", 5)])
    raise AssertionError("no error")
except OutOfStock as error:
    assert error.args == ("ink",)
assert w.log == [("reserve", "pen", 2), ("reserve", "pad", 1), ("reserve", "ink", 5), ("release", "pad", 1), ("release", "pen", 2)]
assert w.stock == {"pen": 10, "ink": 1, "pad": 5}
w = World()
assert raises(OutOfStock, facade(w).place_order, "ann", [("ink", 2)]) and w.log == [("reserve", "ink", 2)]
w = World(accept=False)
try:
    facade(w).place_order("cy", [("pen", 1), ("pad", 2)])
    raise AssertionError("no error")
except PaymentDeclined as error:
    assert error.args == ("cy",)
assert w.log == [("reserve", "pen", 1), ("reserve", "pad", 2), ("charge", "cy", 150), ("release", "pad", 2), ("release", "pen", 1)]
assert w.stock == {"pen": 10, "ink": 1, "pad": 5}
w = World(charge_error=Boom("net"))
assert raises(Boom, facade(w).place_order, "di", [("pen", 1), ("pad", 1)])
assert w.log == [("reserve", "pen", 1), ("reserve", "pad", 1), ("charge", "di", 150), ("release", "pad", 1), ("release", "pen", 1)]
w = World(ship_error=Boom("truck"))
try:
    facade(w).place_order("ed", [("pen", 1), ("ink", 1)])
    raise AssertionError("no error")
except Boom as error:
    assert str(error) == "truck"
assert w.log == [("reserve", "pen", 1), ("reserve", "ink", 1), ("charge", "ed", 550), ("ship", "ed", [("pen", 1), ("ink", 1)]), ("refund", "ed", 550), ("release", "ink", 1), ("release", "pen", 1)]
assert w.stock == {"pen": 10, "ink": 1, "pad": 5}
w = World()
f = facade(w)
assert f.place_order("a", [("pen", 1)])["tracking"] == "T-1" and f.place_order("b", [("pen", 1)])["tracking"] == "T-2"
w = World()
f = facade(w)
for bad_customer in ("", 5, None):
    assert raises(ValueError, f.place_order, bad_customer, [("pen", 1)]), bad_customer
for bad_items in ([], None, "pen", [("nope", 1)], [("pen", 0)], [("pen", -1)], [("pen", True)], [("pen", 1.5)], [("pen", "1")], [(5, 1)], [("pen", 1), ("pen", 2)], [("pen",)], ["pen"], [("pen", 1, 2)], [None]):
    assert raises(ValueError, f.place_order, "ann", bad_items), bad_items
assert w.log == []
class NoRefund:
    reserve = release = charge = ship = staticmethod(lambda *a: True)
assert raises(TypeError, OrderFacade, w, w, object(), prices) and raises(TypeError, OrderFacade, object(), w, w, prices)
assert raises(TypeError, OrderFacade, w, NoRefund(), w, prices)
class Weird:
    reserve = release = charge = refund = ship = 5
assert raises(TypeError, OrderFacade, Weird(), w, w, prices) and raises(TypeError, OrderFacade, w, Weird(), w, prices) and raises(TypeError, OrderFacade, w, w, Weird(), prices)
mine = {"pen": 150}
w9 = World()
f9 = OrderFacade(w9, w9, w9, mine)
mine["pen"] = 1
assert f9.place_order("ann", [("pen", 1)])["total"] == 150
assert raises(ValueError, f9.place_order, "ann", (("pen", 1),))
assert raises(TypeError, OrderFacade, w, w, None, prices)
class OnlyReserve:
    def reserve(self, sku, qty): return True
assert raises(TypeError, OrderFacade, OnlyReserve(), w, w, prices)
for bad_prices in ({"pen": -1}, {"pen": 1.5}, {"pen": True}, {"pen": "5"}):
    assert raises(ValueError, OrderFacade, w, w, w, bad_prices), bad_prices
assert raises(ValueError, OrderFacade, w, w, w, [("pen", 5)]) and raises(ValueError, OrderFacade, w, w, w, None)''',
    solution=r'''class OutOfStock(Exception):
    pass


class PaymentDeclined(Exception):
    pass


class OrderFacade:
    def __init__(self, inventory, payments, shipping, prices):
        for part, names in ((inventory, ("reserve", "release")), (payments, ("charge", "refund")), (shipping, ("ship",))):
            for name in names:
                if not callable(getattr(part, name, None)):
                    raise TypeError("a subsystem needs " + name)
        if type(prices) is not dict or any(type(p) is not int or p < 0 for p in prices.values()):
            raise ValueError("prices must be a dict of ints of at least 0")
        self._inventory = inventory
        self._payments = payments
        self._shipping = shipping
        self._prices = dict(prices)

    def _check(self, customer, items):
        if type(customer) is not str or not customer:
            raise ValueError("customer must be a non-empty string")
        if type(items) is not list or not items:
            raise ValueError("items must be a non-empty list")
        seen = set()
        for item in items:
            if type(item) is not tuple or len(item) != 2:
                raise ValueError("an item is a (sku, qty) pair")
            sku, qty = item
            if type(sku) is not str or sku not in self._prices:
                raise ValueError("unknown sku: " + repr(sku))
            if sku in seen:
                raise ValueError("sku twice: " + sku)
            seen.add(sku)
            if type(qty) is not int or qty < 1:
                raise ValueError("qty must be an int of at least 1")

    def place_order(self, customer, items):
        self._check(customer, items)
        total = sum(self._prices[sku] * qty for sku, qty in items)
        reserved = []
        charged = False
        try:
            for sku, qty in items:
                if not self._inventory.reserve(sku, qty):
                    raise OutOfStock(sku)
                reserved.append((sku, qty))
            if not self._payments.charge(customer, total):
                raise PaymentDeclined(customer)
            charged = True
            tracking = self._shipping.ship(customer, [tuple(i) for i in items])
        except Exception:
            if charged:
                self._payments.refund(customer, total)
            for sku, qty in reversed(reserved):
                self._inventory.release(sku, qty)
            raise
        return {"tracking": tracking, "total": total}''',
    explanation=r'''The facade's value is not hiding three classes; it is owning the **sequence and its undo**. A caller who talks to the subsystems directly has to remember that a failed charge means releasing stock, that a failed shipment means a refund *and* a release, and in which order. `place_order` keeps that knowledge in one `try/except`: what was done (`reserved`, `charged`) decides what is undone, and the reservations are released in **reverse** order, the way a stack unwinds.

Validation happens first and touches nothing, so a bad request leaves `w.log` empty. The refund comes before the releases because the money is the thing most worth returning if a release itself were to fail. The same exception is re-raised so the caller still learns *why* the order failed.''',
    hints=[
        r'''Validate the whole request before the first subsystem call.''',
        r'''Keep a list of what you reserved and a flag for whether you charged; on any failure undo exactly those.''',
        r'''Use a bare `raise` inside `except` to let the original exception continue.''',
    ],
),
P(
    slug='facade-startup-sequence', title='Facade: Start and Stop Services in Dependency Order', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Hide the start order of services behind start() and stop(): dependencies first, reverse order on stop, and a clean unwind when one fails to start.',
    related=[
        {'slug': 'lld-smart-home-facade', 'why': 'One call coordinating several parts.'},
        {'slug': 'python-context-manager-pool', 'why': 'Acquire and release in matching order.'},
    ],
    statement=r'''Write `StartupError` (a subclass of `RuntimeError`) and `ServiceManager(services)`. `services` is a dict from a service name (non-empty `str`) to a pair `(deps, service)`: `deps` is a list of names the service needs, and `service` has callable `start()` and `stop()` (else `TypeError`).

At construction the manager works out the **start order**: repeatedly take the alphabetically smallest service whose dependencies are all already in the order. Raise `ValueError` for a dependency that is not a service name, a service that depends on itself, and a dependency cycle.

- `order` is a property returning the start order as a new list.
- `start()` calls `start()` on every service in order and returns the list of started names. If the manager is already started it raises `RuntimeError("already started")`. If a service's `start()` raises, call `stop()` on the services started so far, **in reverse order** (ignoring errors from those stops), and raise `StartupError("service <name> failed to start")` chained from the original error. The manager is then not started.
- `stop()` calls `stop()` on every started service in **reverse start order** and returns the stopped names. If the manager is not started it does nothing and returns `[]`. If some `stop()` calls raise, it still calls all the others, marks the manager as stopped, and then raises `RuntimeError("failed to stop: a, b")` naming the failed services in the order they were stopped.
- `running()` returns the names that are started, in start order.

**Example**

```python
ServiceManager({"web": (["db"], web), "db": ([], db)}).order   # ['db', 'web']
```''',
    starter=r'''class StartupError(RuntimeError):
    pass


class ServiceManager:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Svc:
    def __init__(self, name, log, fail_start=False, fail_stop=False):
        self.name, self.log, self.fail_start, self.fail_stop = name, log, fail_start, fail_stop
    def start(self):
        self.log.append("start " + self.name)
        if self.fail_start:
            raise OSError("cannot start " + self.name)
    def stop(self):
        self.log.append("stop " + self.name)
        if self.fail_stop:
            raise OSError("cannot stop " + self.name)

def build(spec, log, fail_start=(), fail_stop=()):
    return ServiceManager({name: (deps, Svc(name, log, name in fail_start, name in fail_stop)) for name, deps in spec.items()})

assert issubclass(StartupError, RuntimeError)
log = []
m = build({"web": ["db", "cache"], "db": [], "cache": ["db"], "app": ["web"]}, log)
assert m.order == ["db", "cache", "web", "app"] and log == [] and m.running() == []
o = m.order
o.append("x")
assert m.order == ["db", "cache", "web", "app"]
assert m.start() == ["db", "cache", "web", "app"] and log == ["start db", "start cache", "start web", "start app"] and m.running() == ["db", "cache", "web", "app"]
assert raises(RuntimeError, m.start) and log == ["start db", "start cache", "start web", "start app"]
try:
    m.start()
except RuntimeError as error:
    assert str(error) == "already started"
log.clear()
assert m.stop() == ["app", "web", "cache", "db"] and log == ["stop app", "stop web", "stop cache", "stop db"] and m.running() == []
log.clear()
assert m.stop() == [] and log == []
assert m.start() == ["db", "cache", "web", "app"]
log.clear()
log2 = []
m2 = build({"b": [], "a": [], "c": ["a", "b"], "0": []}, log2)
assert m2.order == ["0", "a", "b", "c"]
m3 = build({"z": [], "y": ["z"], "x": []}, [])
assert m3.order == ["x", "z", "y"]
assert build({}, []).order == [] and build({}, []).start() == [] and build({}, []).stop() == []
log3 = []
m4 = build({"db": [], "cache": ["db"], "web": ["cache"]}, log3, fail_start=("web",))
try:
    m4.start()
    raise AssertionError("no error")
except StartupError as error:
    assert str(error) == "service web failed to start" and isinstance(error.__cause__, OSError) and str(error.__cause__) == "cannot start web"
assert log3 == ["start db", "start cache", "start web", "stop cache", "stop db"] and m4.running() == []
assert m4.stop() == []
log4 = []
m5 = build({"db": [], "cache": ["db"], "web": ["cache"]}, log4, fail_start=("db",))
assert raises(StartupError, m5.start) and log4 == ["start db"]
log5 = []
m6 = build({"db": [], "cache": ["db"], "web": ["cache"]}, log5, fail_start=("cache",), fail_stop=("db",))
assert raises(StartupError, m6.start) and log5 == ["start db", "start cache", "stop db"] and m6.running() == []
log6 = []
m7 = build({"a": [], "b": ["a"], "c": ["b"], "d": ["c"]}, log6, fail_stop=("c", "a"))
m7.start()
log6.clear()
try:
    m7.stop()
    raise AssertionError("no error")
except RuntimeError as error:
    assert str(error) == "failed to stop: c, a" and not isinstance(error, StartupError)
assert log6 == ["stop d", "stop c", "stop b", "stop a"] and m7.running() == []
assert m7.stop() == [] and m7.start() == ["a", "b", "c", "d"]
log7 = []
m8 = build({"a": [], "b": ["a"]}, log7, fail_start=("a",))
assert raises(StartupError, m8.start)
for spec in ({"a": ["missing"]}, {"a": ["a"]}, {"a": ["b"], "b": ["a"]}, {"a": ["c"], "b": ["a"], "c": ["b"], "d": []}):
    assert raises(ValueError, build, spec, []), spec
assert raises(TypeError, ServiceManager, {"a": ([], object())}) and raises(TypeError, ServiceManager, {"a": ([], None)})
class OnlyStart:
    def start(self): pass
assert raises(TypeError, ServiceManager, {"a": ([], OnlyStart())})
class OnlyStop:
    def stop(self): pass
class NotCallable:
    start = stop = 5
assert raises(TypeError, ServiceManager, {"a": ([], OnlyStop())}) and raises(TypeError, ServiceManager, {"a": ([], NotCallable())})
m10 = build({"a": ["x", "y"], "x": [], "y": ["x"]}, [])
assert m10.order == ["x", "y", "a"]
shown = m10.running()
m10.start()
shown = m10.running()
shown.append("junk")
assert m10.running() == ["x", "y", "a"]
assert m8.running() == []''',
    solution=r'''class StartupError(RuntimeError):
    pass


class ServiceManager:
    def __init__(self, services):
        if type(services) is not dict:
            raise TypeError("services must be a dict")
        self._deps = {}
        self._services = {}
        for name, entry in services.items():
            if type(name) is not str or not name:
                raise ValueError("a service name is a non-empty string")
            if type(entry) is not tuple or len(entry) != 2:
                raise TypeError("an entry is a (deps, service) pair")
            deps, service = entry
            if type(deps) is not list or any(type(d) is not str for d in deps):
                raise TypeError("deps must be a list of names")
            if not callable(getattr(service, "start", None)) or not callable(getattr(service, "stop", None)):
                raise TypeError("a service needs start and stop methods")
            self._deps[name] = list(deps)
            self._services[name] = service
        for name, deps in self._deps.items():
            for dep in deps:
                if dep not in self._deps:
                    raise ValueError(name + " needs unknown service " + dep)
        self._order = self._sorted()
        self._running = []

    def _sorted(self):
        order = []
        left = set(self._deps)
        while left:
            ready = sorted(n for n in left if all(d in order for d in self._deps[n]))
            if not ready:
                raise ValueError("dependency cycle")
            order.append(ready[0])
            left.remove(ready[0])
        return order

    @property
    def order(self):
        return list(self._order)

    def running(self):
        return list(self._running)

    def start(self):
        if self._running:
            raise RuntimeError("already started")
        started = []
        for name in self._order:
            try:
                self._services[name].start()
            except Exception as error:
                for done in reversed(started):
                    try:
                        self._services[done].stop()
                    except Exception:
                        pass
                raise StartupError("service " + name + " failed to start") from error
            started.append(name)
        self._running = started
        return list(started)

    def stop(self):
        stopped = []
        failed = []
        for name in reversed(self._running):
            try:
                self._services[name].stop()
            except Exception:
                failed.append(name)
            stopped.append(name)
        self._running = []
        if failed:
            raise RuntimeError("failed to stop: " + ", ".join(failed))
        return stopped''',
    explanation=r'''`start()` and `stop()` are the whole interface, and the facade's job is everything between them: **order** (dependencies first, the alphabetically smallest ready service so the order is the same every run), **unwinding** (a service that fails to start must not leave the earlier ones running), and **collecting** (one service that cannot stop must not stop the others from stopping).

Two decisions are worth defending. Errors from the unwinding stops are swallowed because the error that matters is the original start failure, which is kept as `__cause__`; and a failed `stop()` still marks the manager as stopped, because a retry would stop the healthy services twice. The cycle check falls out of the ordering loop: if nothing is ready and something is left, those services wait on each other.''',
    hints=[
        r'''Compute the order once in the constructor: pick the smallest name whose dependencies are all already ordered; if none is ready, there is a cycle.''',
        r'''In `start`, keep the names started so far; on failure stop them in reverse and raise `StartupError(...) from error`.''',
        r'''In `stop`, wrap each call in `try` and keep going; raise one `RuntimeError` at the end.''',
    ],
),
P(
    slug='facade-settings-loader', title='Facade: One load() Over Parsing, Validation and Defaults', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Hide a key = value parser, type checks, defaults and required keys behind one load call that reports the first problem with its line number.',
    related=[
        {'slug': 'lld-config-builder', 'why': 'Another way to build a validated configuration.'},
        {'slug': 'smell-report', 'why': 'Spot a facade that turns into a god class.'},
    ],
    statement=r'''Write `SettingsFacade(schema)`. `schema` is a dict from a key to a tuple: `(type,)` for a **required** key, or `(type, default)` for an optional one, where `type` is `str`, `int` or `bool` and the default has exactly that type (`bool` is not an `int` here). A key is a non-empty `str` without spaces or `=`. A bad schema raises `ValueError`.

`load(text)` (`text` must be a `str`, else `TypeError`) parses a settings file and returns a **new dict** with every schema key:

- Lines are stripped. Blank lines and lines starting with `#` are ignored.
- Every other line is `key = value`: split at the **first** `=`, strip both sides. A line with no `=` raises `ValueError("line N: expected key = value")` (`N` counts from 1, including ignored lines).
- A key that is not in the schema raises `ValueError("line N: unknown key K")`; a key that appears twice raises `ValueError("line N: duplicate key K")`.
- Values: for `str` the text as it is (it may be empty); for `int` an optional `-` followed by digits only, else `ValueError("line N: K must be an int")`; for `bool` exactly `true` or `false`, else `ValueError("line N: K must be true or false")`.
- Lines are checked in order, and the **first** problem is the one reported.
- After all lines, required keys that were not given raise `ValueError("missing: a, b")` (sorted). Optional keys that were not given get their default.

**Example**

```python
SettingsFacade({"port": (int, 80), "name": (str,)}).load("name = web\n# comment\nport = 8080")
# {'port': 8080, 'name': 'web'}
```''',
    starter=r'''class SettingsFacade:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def message(call, *args):
    try:
        call(*args)
    except ValueError as error:
        return str(error)
    return None

schema = {"name": (str,), "port": (int, 80), "debug": (bool, False), "motto": (str, "hi"), "limit": (int,)}
f = SettingsFacade(schema)
r = f.load("name = web\nlimit = 5")
assert r == {"name": "web", "port": 80, "debug": False, "motto": "hi", "limit": 5}
assert f.load("name=web\nlimit=-12\nport = 8080\ndebug = true\nmotto =") == {"name": "web", "port": 8080, "debug": True, "motto": "", "limit": -12}
assert f.load("\n# a comment\n   \n  name   =   web  \n#limit = 9\n limit = 0\n") == {"name": "web", "port": 80, "debug": False, "motto": "hi", "limit": 0}
assert f.load("name = a = b\nlimit = 1")["name"] == "a = b" and f.load("name = x # not a comment\nlimit = 1")["name"] == "x # not a comment"
assert f.load("name = web\nlimit = 007\nport = -0")["limit"] == 7
first, second = f.load("name = a\nlimit = 1"), f.load("name = a\nlimit = 1")
first["name"] = "changed"
assert second["name"] == "a" and f.load("name = a\nlimit = 1")["name"] == "a"
assert message(f.load, "name = web\nlimit = 1\nbogus = 3") == "line 3: unknown key bogus"
assert message(f.load, "name = web\nname = again\nlimit = 1") == "line 2: duplicate key name"
assert message(f.load, "# top\n\nname web") == "line 3: expected key = value"
assert message(f.load, "name = web\nlimit = five") == "line 2: limit must be an int"
for bad_int in ("1.5", "", "+5", "--5", "5 5", "0x10", "-", "1e3", "\u0663", " "):
    assert message(f.load, "name = web\nlimit = " + bad_int) == "line 2: limit must be an int", bad_int
for bad_bool in ("True", "TRUE", "yes", "1", "", "no"):
    assert message(f.load, "name = web\nlimit = 1\ndebug = " + bad_bool) == "line 3: debug must be true or false", bad_bool
assert f.load("name = web\nlimit = 1\ndebug = false")["debug"] is False
assert message(f.load, "limit = 1") == "missing: name" and message(f.load, "") == "missing: limit, name" and message(f.load, "# only\n\n") == "missing: limit, name"
assert message(f.load, "bogus = 1\nlimit = x") == "line 1: unknown key bogus"
assert message(f.load, "limit = x\nbogus = 1") == "line 1: limit must be an int"
assert message(f.load, "name = a\nname = b\nbogus = 1") == "line 2: duplicate key name"
assert message(f.load, "port = x\nname = n") == "line 1: port must be an int"
assert message(f.load, "name = a\r\nlimit = 3\r\n") is None and f.load("name = a\r\nlimit = 3\r\n")["limit"] == 3
only_optional = SettingsFacade({"a": (int, 1), "b": (bool, True)})
assert only_optional.load("") == {"a": 1, "b": True} and only_optional.load("b = false") == {"a": 1, "b": False}
assert SettingsFacade({}).load("") == {} and message(SettingsFacade({}).load, "x = 1") == "line 1: unknown key x"
for bad in (None, 5, b"name = x", ["name = x"]):
    assert raises(TypeError, f.load, bad), bad
for bad_schema in ([], None, {"a": int}, {"a": ()}, {"a": (float,)}, {"a": (list,)}, {"a": (int, "1")}, {"a": (int, True)}, {"a": (bool, 1)}, {"a": (str, 5)}, {"a": (int, 1, 2)}, {"a": (5,)},
                   {"": (int,)}, {"a b": (int,)}, {"a=b": (int,)}, {5: (int,)}, {"a": [int]}):
    assert raises(ValueError, SettingsFacade, bad_schema), bad_schema
mine = {"k": (int, 1)}
g = SettingsFacade(mine)
mine["k"] = (str,)
mine["j"] = (int,)
assert g.load("") == {"k": 1}''',
    solution=r'''_TYPES = (str, int, bool)


class SettingsFacade:
    def __init__(self, schema):
        if type(schema) is not dict:
            raise ValueError("schema must be a dict")
        self._schema = {}
        for key, spec in schema.items():
            if type(key) is not str or not key or "=" in key or any(ch.isspace() for ch in key):
                raise ValueError("bad key: " + repr(key))
            if type(spec) is not tuple or len(spec) not in (1, 2) or spec[0] not in _TYPES:
                raise ValueError("bad spec for " + key)
            if len(spec) == 2 and type(spec[1]) is not spec[0]:
                raise ValueError("the default of " + key + " must be a " + spec[0].__name__)
            self._schema[key] = spec

    def load(self, text):
        if type(text) is not str:
            raise TypeError("text must be a string")
        found = {}
        for number, raw in enumerate(text.splitlines(), 1):
            line = raw.strip()
            if not line or line.startswith("#"):
                continue
            if "=" not in line:
                raise ValueError("line " + str(number) + ": expected key = value")
            key, value = (part.strip() for part in line.split("=", 1))
            if key not in self._schema:
                raise ValueError("line " + str(number) + ": unknown key " + key)
            if key in found:
                raise ValueError("line " + str(number) + ": duplicate key " + key)
            found[key] = self._convert(number, key, value)
        missing = sorted(k for k, spec in self._schema.items() if len(spec) == 1 and k not in found)
        if missing:
            raise ValueError("missing: " + ", ".join(missing))
        return {k: found[k] if k in found else spec[1] for k, spec in self._schema.items()}

    def _convert(self, number, key, value):
        kind = self._schema[key][0]
        where = "line " + str(number) + ": " + key
        if kind is str:
            return value
        if kind is int:
            digits = value[1:] if value.startswith("-") else value
            if not digits or not all(ch in "0123456789" for ch in digits):
                raise ValueError(where + " must be an int")
            return int(value)
        if value not in ("true", "false"):
            raise ValueError(where + " must be true or false")
        return value == "true"''',
    explanation=r'''`load` is the one call a program needs, and behind it sit four separate jobs: **parsing** (strip, skip comments, split on the first `=`), **validation** (known key, no duplicate, the right type), **conversion** (text to `int` or `bool`) and **defaults and required keys**. The caller sees none of the seams, and a bad file gives one message with a line number.

The tests pin the places where such a loader usually drifts. The `=` is split **once**, so a value may contain `=`; `#` only starts a comment at the start of a line; `int` accepts only `-` and the digits `0-9` (`str.isdigit` would accept `"\u0663"`, and `int()` itself accepts `"+5"` and `" 5"`); and errors are reported in line order, so the first bad line wins even when a later line is also wrong and even when a required key is also missing.''',
    hints=[
        r'''`line.split("=", 1)` splits only at the first `=`.''',
        r'''For `int`, check the characters yourself: an optional leading `-`, then only `0123456789`.''',
        r'''Report problems while you read the lines; check for missing required keys only after the last line.''',
    ],
),
]
