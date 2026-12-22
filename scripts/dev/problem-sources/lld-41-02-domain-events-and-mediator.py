# LLD 41.2 (Domain events and mediator): an in-process event bus with isolated handlers, an aggregate that collects its events, and a command mediator with a behaviour pipeline.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-41-02-domain-events-and-mediator.py
LECTURE = 'lld/41-unit-testing-and-domain-events-in-lld/02-domain-events-and-mediator/README.md'

PROBLEMS = [
P(
    slug='evt41-event-bus', title='Domain Events: An In-Process Event Bus With Isolated Handlers', topic='python-fundamentals', difficulty='intermediate', module=LECTURE,
    description='Write a bus where handlers subscribe by event type, run in order, cannot break each other, and can be removed again.',
    related=[
        {'slug': 'event-bus', 'why': 'A smaller event bus exercise.'},
        {'slug': 'observer-event-bus', 'why': 'The Observer view of the same idea.'},
    ],
    statement=r'''Write `EventBus`.

- `subscribe(event_type, handler)` registers `handler` for events that are an instance of `event_type` (so a handler for a base class also receives events of its subclasses). `event_type` must be a class and `handler` callable (`TypeError`). Subscribing the same handler to the same type twice raises `ValueError`. It returns a function `unsubscribe()`: calling it removes that subscription, and calling it again does nothing.
- `publish(event)` calls `handler(event)` for every matching subscription, in the order the subscriptions were made, and returns a list of the exceptions the handlers raised (in order; an empty list if none did). **One failing handler must not stop the others.** `publish(None)` raises `TypeError`.
- The handlers are taken as a **snapshot** when `publish` starts: a handler that subscribes or unsubscribes during a publish does not change who is called in this publish (it affects later ones).
- Only `Exception` subclasses are collected; a `BaseException` such as `KeyboardInterrupt` goes through to the caller.
- A publish that matches no handler returns `[]`.

**Example**

```python
bus = EventBus()
bus.subscribe(OrderPaid, send_receipt)
bus.subscribe(OrderPaid, award_points)
bus.publish(OrderPaid("o1"))     # both run; [] if neither failed
```''',
    starter=r'''class EventBus:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class Base:
    pass
class Child(Base):
    pass
class Other:
    pass
log = []
bus = EventBus()
assert bus.publish(Base()) == []
unsub_a = bus.subscribe(Base, lambda e: log.append(("a", type(e).__name__)))
bus.subscribe(Child, lambda e: log.append(("b", type(e).__name__)))
bus.subscribe(Base, lambda e: log.append(("c", type(e).__name__)))
assert bus.publish(Base()) == [] and log == [("a", "Base"), ("c", "Base")]
log.clear()
assert bus.publish(Child()) == [] and log == [("a", "Child"), ("b", "Child"), ("c", "Child")]
log.clear()
assert bus.publish(Other()) == [] and log == []
assert callable(unsub_a)
unsub_a()
unsub_a()
assert bus.publish(Base()) == [] and log == [("c", "Base")]
log.clear()
def bad(event):
    raise ValueError("bad handler")
def worse(event):
    raise KeyError("worse")
bus2 = EventBus()
seen = []
bus2.subscribe(Base, lambda e: seen.append(1))
bus2.subscribe(Base, bad)
bus2.subscribe(Base, lambda e: seen.append(2))
bus2.subscribe(Base, worse)
bus2.subscribe(Base, lambda e: seen.append(3))
errors = bus2.publish(Base())
assert seen == [1, 2, 3] and [type(e) for e in errors] == [ValueError, KeyError] and str(errors[0]) == "bad handler"
bus3 = EventBus()
order = []
def late_adder(event):
    order.append("first")
    bus3.subscribe(Base, lambda e: order.append("added"))
bus3.subscribe(Base, late_adder)
bus3.subscribe(Base, lambda e: order.append("second"))
bus3.publish(Base())
assert order == ["first", "second"]
order.clear()
bus3.publish(Base())
assert order == ["first", "second", "added"]
bus4 = EventBus()
calls = []
holder = {}
def self_removing(event):
    calls.append("self")
    holder["off"]()
holder["off"] = bus4.subscribe(Base, self_removing)
bus4.subscribe(Base, lambda e: calls.append("other"))
bus4.publish(Base())
bus4.publish(Base())
assert calls == ["self", "other", "other"]
bus5 = EventBus()
calls = []
def remove_next(event):
    calls.append("remover")
    holder["next_off"]()
bus5.subscribe(Base, remove_next)
holder["next_off"] = bus5.subscribe(Base, lambda e: calls.append("removed-but-still-runs"))
bus5.publish(Base())
bus5.publish(Base())
assert calls == ["remover", "removed-but-still-runs", "remover"]
handler = lambda e: None
bus6 = EventBus()
off = bus6.subscribe(Base, handler)
assert raises(ValueError, bus6.subscribe, Base, handler)
bus6.subscribe(Child, handler)
off()
assert bus6.subscribe(Base, handler) is not None
bus9 = EventBus()
many = []
shared_h = many.append
bus9.subscribe(Base, shared_h)
off_child = bus9.subscribe(Child, shared_h)
off_child()
bus9.publish(Base())
assert len(many) == 1
bus7 = EventBus()
hits = []
def h(e):
    hits.append(e)
off1 = bus7.subscribe(Base, h)
off1()
bus7.subscribe(Base, h)
bus7.publish(Base())
assert len(hits) == 1
ev = Child()
got = []
wide = EventBus()
wide.subscribe(object, got.append)
wide.publish(ev)
wide.publish("text")
wide.publish(5)
assert got == [ev, "text", 5]
a, b = EventBus(), EventBus()
shared = []
a.subscribe(Base, shared.append)
b.publish(Base())
assert shared == []
def interrupt(event):
    raise KeyboardInterrupt()
bus8 = EventBus()
bus8.subscribe(Base, interrupt)
assert raises(KeyboardInterrupt, bus8.publish, Base())
for bad_type in (5, "Base", None, Base(), [Base]):
    assert raises(TypeError, EventBus().subscribe, bad_type, lambda e: None), bad_type
for bad_handler in (None, 5, "f"):
    assert raises(TypeError, EventBus().subscribe, Base, bad_handler), bad_handler
assert raises(TypeError, EventBus().publish, None)''',
    solution=r'''class EventBus:
    def __init__(self):
        self._subs = []

    def subscribe(self, event_type, handler):
        if not isinstance(event_type, type):
            raise TypeError("event_type must be a class")
        if not callable(handler):
            raise TypeError("handler must be callable")
        if any(t is event_type and h is handler for t, h in self._subs):
            raise ValueError("already subscribed")
        entry = (event_type, handler)
        self._subs.append(entry)

        def unsubscribe():
            for index, existing in enumerate(self._subs):
                if existing is entry:
                    del self._subs[index]
                    return

        return unsubscribe

    def publish(self, event):
        if event is None:
            raise TypeError("event must not be None")
        errors = []
        for event_type, handler in list(self._subs):
            if isinstance(event, event_type):
                try:
                    handler(event)
                except Exception as error:
                    errors.append(error)
        return errors''',
    explanation=r'''A bus separates **who announces** from **who reacts**: `OrderService` publishes `OrderPaid` and neither knows nor cares whether a receipt handler exists. The two promises that make it safe to use are isolation and a stable snapshot. Isolation: each handler runs in its own `try`, so a broken receipt email cannot stop loyalty points (the lecture's SMTP incident). Snapshot: `publish` loops over a **copy** of the subscription list, so a handler that adds or removes subscriptions cannot make the loop skip or repeat someone.

`isinstance` is what lets a handler for a base event class see every subclass, and the unsubscribe function compares the exact subscription entry (not the handler), which is why unsubscribing twice, or after the same handler was subscribed again, removes only the right one. Only `Exception` is collected: swallowing `KeyboardInterrupt` would make the program impossible to stop.''',
    hints=[
        r'''Keep a list of `(event_type, handler)` pairs and loop over `list(self._subs)`.''',
        r'''Use `isinstance(event, event_type)` to match subclasses.''',
        r'''Wrap each handler call in `try / except Exception` and collect the errors.''',
    ],
),
P(
    slug='evt41-aggregate-events', title='Domain Events: An Order That Records Its Own Events', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write immutable event classes, an order that records an event for each legal change, and a service that publishes them only after the change succeeded.',
    related=[
        {'slug': 'evt41-event-bus', 'why': 'The bus that carries these events.'},
        {'slug': 'transactional-outbox', 'why': 'How events leave a transaction safely.'},
    ],
    statement=r'''Write the events, the aggregate and the service of a small order domain.

Events `OrderPaid(order_id, amount_cents)` and `OrderCancelled(order_id)`:

- Fields are readable and the event cannot be changed afterwards (setting or deleting any attribute raises `AttributeError`).
- Two events of the same class with the same field values are equal and have the same hash; events of different classes are never equal; comparing with a non-event gives `False`.
- `order_id` is a non-empty `str` and `amount_cents` an `int` greater than `0` (not `bool`): `TypeError` for a wrong type, `ValueError` for an empty id or an amount of `0` or less.

`Order(order_id, amount_cents)` (same checks as `OrderPaid`) has `state`, starting at `"NEW"`:

- `pay()` moves `NEW` to `PAID` and records an `OrderPaid(order_id, amount_cents)`.
- `cancel()` moves `NEW` to `CANCELLED` and records an `OrderCancelled(order_id)`.
- Any other move (paying a paid order, cancelling a paid order, anything after `CANCELLED`) raises `ValueError`, changes nothing and records nothing.
- `pull_events()` returns the recorded events as a list, **oldest first**, and empties the record, so the same event is never delivered twice.

`OrderService(bus)` (`bus` needs a callable `publish`; `TypeError` otherwise):

- `pay(order)` calls `order.pay()` and then publishes every event from `order.pull_events()` to the bus, in order, and returns that list. If `order.pay()` raises, nothing is published. `order` must be an `Order` (`TypeError`).

**Example**

```python
order = Order("o1", 500)
OrderService(bus).pay(order)    # [OrderPaid('o1', 500)] published once
```''',
    starter=r'''class OrderPaid:
    ...


class OrderCancelled:
    ...


class Order:
    ...


class OrderService:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

p = OrderPaid("o1", 500)
assert p.order_id == "o1" and p.amount_cents == 500
assert p == OrderPaid("o1", 500) and p != OrderPaid("o1", 501) and p != OrderPaid("o2", 500)
assert hash(p) == hash(OrderPaid("o1", 500)) and len({p, OrderPaid("o1", 500), OrderPaid("o2", 500)}) == 2
assert (p == ("o1", 500)) is False and (p == None) is False and (p == "o1") is False
c = OrderCancelled("o1")
assert c.order_id == "o1" and c == OrderCancelled("o1") and c != OrderCancelled("o2") and hash(c) == hash(OrderCancelled("o1"))
assert (c == p) is False and (p == c) is False and (c == "o1") is False
class Special(OrderCancelled):
    pass
assert (Special("o1") == OrderCancelled("o1")) is False and (OrderCancelled("o1") == Special("o1")) is False
for event, name, value in ((p, "order_id", "x"), (p, "amount_cents", 1), (p, "extra", 1), (c, "order_id", "x"), (c, "extra", 1), (p, "_x", 1), (p, "_order_id", "x"), (c, "_order_id", "x")):
    assert raises(AttributeError, setattr, event, name, value), name
assert raises(AttributeError, delattr, p, "order_id") and raises(AttributeError, delattr, c, "order_id") and raises(AttributeError, delattr, p, "_order_id") and raises(AttributeError, delattr, c, "_order_id")
assert p.order_id == "o1" and c.order_id == "o1"
for bad in (5, None, ["o"], b"o"):
    assert raises(TypeError, OrderPaid, bad, 5) and raises(TypeError, OrderCancelled, bad) and raises(TypeError, Order, bad, 5), bad
assert raises(ValueError, OrderPaid, "", 5) and raises(ValueError, OrderCancelled, "") and raises(ValueError, Order, "", 5)
for bad in ("5", 5.0, None, True):
    assert raises(TypeError, OrderPaid, "o", bad) and raises(TypeError, Order, "o", bad), bad
for bad in (0, -5):
    assert raises(ValueError, OrderPaid, "o", bad) and raises(ValueError, Order, "o", bad), bad
o = Order("o1", 500)
assert o.state == "NEW" and o.pull_events() == []
o.pay()
assert o.state == "PAID"
assert o.pull_events() == [OrderPaid("o1", 500)] and o.pull_events() == []
assert raises(ValueError, o.pay) and raises(ValueError, o.cancel) and o.state == "PAID" and o.pull_events() == []
k = Order("o2", 300)
k.cancel()
assert k.state == "CANCELLED" and k.pull_events() == [OrderCancelled("o2")]
assert raises(ValueError, k.pay) and raises(ValueError, k.cancel) and k.state == "CANCELLED" and k.pull_events() == []
m = Order("o3", 100)
m.pay()
first = m.pull_events()
first.append("junk")
assert m.pull_events() == []
n = Order("o4", 100)
n.pay()
assert n.pull_events()[0].amount_cents == 100
q = Order("o5", 700)
q.pay()
q.pull_events()
assert raises(ValueError, q.pay) and q.pull_events() == []
class FakeBus:
    def __init__(self):
        self.published = []
    def publish(self, event):
        self.published.append(event)
bus = FakeBus()
svc = OrderService(bus)
order = Order("o6", 900)
result = svc.pay(order)
assert result == [OrderPaid("o6", 900)] and bus.published == [OrderPaid("o6", 900)] and order.state == "PAID"
assert order.pull_events() == []
assert raises(ValueError, svc.pay, order) and bus.published == [OrderPaid("o6", 900)]
cancelled = Order("o7", 50)
cancelled.cancel()
before = bus.published[:]
assert raises(ValueError, svc.pay, cancelled) and bus.published == before
assert cancelled.pull_events() == [OrderCancelled("o7")]
class RecordingBus:
    def __init__(self):
        self.order = []
    def publish(self, event):
        self.order.append(type(event).__name__)
rb = RecordingBus()
OrderService(rb).pay(Order("o9", 5))
assert rb.order == ["OrderPaid"]
class Exploding:
    def publish(self, event):
        raise RuntimeError("bus down")
assert raises(RuntimeError, OrderService(Exploding()).pay, Order("o10", 5))
for bad in (None, 5, "bus", object()):
    assert raises(TypeError, OrderService, bad), bad
class NotCallable:
    publish = 5
assert raises(TypeError, OrderService, NotCallable())
for bad in (None, "o1", 5, object()):
    assert raises(TypeError, OrderService(FakeBus()).pay, bad), bad''',
    solution=r'''def _check_id(value):
    if type(value) is not str:
        raise TypeError("order_id must be a string")
    if not value:
        raise ValueError("order_id must not be empty")


def _check_amount(value):
    if type(value) is not int:
        raise TypeError("amount_cents must be an int")
    if value <= 0:
        raise ValueError("amount_cents must be positive")


class _Event:
    __slots__ = ()
    _fields = ()

    def __setattr__(self, name, value):
        raise AttributeError("an event cannot be changed")

    def __delattr__(self, name):
        raise AttributeError("an event cannot be changed")

    def _key(self):
        return tuple(object.__getattribute__(self, "_" + f) for f in self._fields)

    def __eq__(self, other):
        if type(other) is not type(self):
            return NotImplemented
        return self._key() == other._key()

    def __hash__(self):
        return hash((type(self).__name__, self._key()))

    def __repr__(self):
        return type(self).__name__ + repr(self._key())


class OrderPaid(_Event):
    __slots__ = ("_order_id", "_amount_cents")
    _fields = ("order_id", "amount_cents")

    def __init__(self, order_id, amount_cents):
        _check_id(order_id)
        _check_amount(amount_cents)
        object.__setattr__(self, "_order_id", order_id)
        object.__setattr__(self, "_amount_cents", amount_cents)

    @property
    def order_id(self):
        return self._order_id

    @property
    def amount_cents(self):
        return self._amount_cents


class OrderCancelled(_Event):
    __slots__ = ("_order_id",)
    _fields = ("order_id",)

    def __init__(self, order_id):
        _check_id(order_id)
        object.__setattr__(self, "_order_id", order_id)

    @property
    def order_id(self):
        return self._order_id


class Order:
    def __init__(self, order_id, amount_cents):
        _check_id(order_id)
        _check_amount(amount_cents)
        self._order_id = order_id
        self._amount_cents = amount_cents
        self.state = "NEW"
        self._events = []

    def pay(self):
        if self.state != "NEW":
            raise ValueError("cannot pay an order that is " + self.state)
        self.state = "PAID"
        self._events.append(OrderPaid(self._order_id, self._amount_cents))

    def cancel(self):
        if self.state != "NEW":
            raise ValueError("cannot cancel an order that is " + self.state)
        self.state = "CANCELLED"
        self._events.append(OrderCancelled(self._order_id))

    def pull_events(self):
        events, self._events = self._events, []
        return events


class OrderService:
    def __init__(self, bus):
        if not callable(getattr(bus, "publish", None)):
            raise TypeError("bus needs a publish method")
        self._bus = bus

    def pay(self, order):
        if type(order) is not Order:
            raise TypeError("order must be an Order")
        order.pay()
        events = order.pull_events()
        for event in events:
            self._bus.publish(event)
        return events''',
    explanation=r'''The aggregate does the **business** and only remembers what happened: `pay()` changes the state and appends an `OrderPaid` to a private list; it does not know a bus exists. The service pulls those events **after** the state change succeeded and hands them to the bus, so an illegal `pay()` raises before anything is announced, and a published event always describes something that really happened.

`pull_events` swaps in a new empty list, so the same event cannot be delivered twice even if `pay` is called by a retry. Events are immutable value objects for the reason in the lecture's "mutation side effects" incident: when one listener could edit the event in place, the next listener saw an amount the customer never paid. With no setters and equality by value, a test can simply assert `bus.published == [OrderPaid("o6", 900)]`.''',
    hints=[
        r'''Make the events immutable with no setters and build `__eq__` and `__hash__` from the same fields.''',
        r'''Record the event inside `pay()` and `cancel()`, only after the state check passed.''',
        r'''In the service, publish the pulled events only after `order.pay()` returned.''',
    ],
),
P(
    slug='evt41-mediator-pipeline', title='Mediator: One Handler Per Command and a Behaviour Pipeline', topic='python-fundamentals', difficulty='advanced', module=LECTURE,
    description='Write a mediator that sends each command to exactly one handler through a chain of wrapping behaviours such as logging or validation.',
    related=[
        {'slug': 'lld-chat-mediator', 'why': 'Another mediator exercise.'},
        {'slug': 'middleware-pipeline', 'why': 'Another chain of wrapping steps.'},
    ],
    statement=r'''A **command** says "do this" and has exactly one handler; an **event** says "this happened" and has many. Write `Mediator`, the command side.

- `register(command_type, handler)`: `command_type` must be a class and `handler` callable (`TypeError`). Each command type has **one** handler: registering a second one for the same type raises `ValueError`.
- `send(command)` finds the handler by the **exact** class of the command (a subclass does not use its parent's handler) and returns whatever the handler returns. If there is no handler, raise `LookupError` and call no behaviour.
- `add_behavior(behavior)` adds a wrapper that the command passes through on its way to the handler. A behaviour is `behavior(command, next)`: it can do something before and after calling `next(command)`, change the command it passes on, or skip `next` altogether and return its own result. A non-callable raises `TypeError`.
- Behaviours run in the order they were added, **the first one added is the outermost**: with behaviours A then B the order is A-before, B-before, handler, B-after, A-after. Every `send` runs through all behaviours that exist when it is called.
- Exceptions raised by a behaviour or by the handler go through to the caller.

**Example**

```python
m = Mediator()
m.register(PayOrder, lambda cmd: "paid " + cmd.order_id)
m.add_behavior(lambda cmd, next: "[" + next(cmd) + "]")
m.send(PayOrder("o1"))     # '[paid o1]'
```''',
    starter=r'''class Mediator:
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

class PayOrder:
    def __init__(self, order_id):
        self.order_id = order_id
class CancelOrder:
    def __init__(self, order_id):
        self.order_id = order_id
class RushPay(PayOrder):
    pass
m = Mediator()
m.register(PayOrder, lambda cmd: "paid " + cmd.order_id)
m.register(CancelOrder, lambda cmd: "cancelled " + cmd.order_id)
assert m.send(PayOrder("o1")) == "paid o1" and m.send(CancelOrder("o2")) == "cancelled o2"
assert raises(LookupError, m.send, RushPay("o3"))
assert raises(LookupError, m.send, "text") and raises(LookupError, m.send, None) and raises(LookupError, m.send, 5)
assert raises(ValueError, m.register, PayOrder, lambda cmd: "again") and m.send(PayOrder("o4")) == "paid o4"
m.register(RushPay, lambda cmd: "rush " + cmd.order_id)
assert m.send(RushPay("o5")) == "rush o5" and m.send(PayOrder("o5")) == "paid o5"
none_handler = Mediator()
none_handler.register(PayOrder, lambda cmd: None)
assert none_handler.send(PayOrder("x")) is None
log = []
m2 = Mediator()
m2.register(PayOrder, lambda cmd: log.append("handler") or "result")
def make(name):
    def behavior(cmd, next):
        log.append(name + "-before")
        result = next(cmd)
        log.append(name + "-after")
        return result
    return behavior
m2.add_behavior(make("A"))
m2.add_behavior(make("B"))
assert m2.send(PayOrder("o1")) == "result"
assert log == ["A-before", "B-before", "handler", "B-after", "A-after"]
log.clear()
m2.send(PayOrder("o2"))
assert log == ["A-before", "B-before", "handler", "B-after", "A-after"]
m3 = Mediator()
m3.register(PayOrder, lambda cmd: "paid " + cmd.order_id)
assert m3.send(PayOrder("a")) == "paid a"
m3.add_behavior(lambda cmd, next: next(cmd).upper())
assert m3.send(PayOrder("a")) == "PAID A"
m3.add_behavior(lambda cmd, next: "<" + next(cmd) + ">")
assert m3.send(PayOrder("a")) == "<PAID A>"
m4 = Mediator()
calls = []
m4.register(PayOrder, lambda cmd: calls.append(cmd.order_id) or "handled")
m4.add_behavior(lambda cmd, next: "blocked" if cmd.order_id == "bad" else next(cmd))
assert m4.send(PayOrder("bad")) == "blocked" and calls == []
assert m4.send(PayOrder("good")) == "handled" and calls == ["good"]
m5 = Mediator()
m5.register(PayOrder, lambda cmd: cmd.order_id)
m5.add_behavior(lambda cmd, next: next(PayOrder(cmd.order_id + "!")))
m5.add_behavior(lambda cmd, next: next(PayOrder(cmd.order_id + "?")))
assert m5.send(PayOrder("x")) == "x!?"
m6 = Mediator()
m6.register(PayOrder, lambda cmd: "ok")
log6 = []
m6.add_behavior(lambda cmd, next: log6.append("seen") or next(cmd))
assert raises(LookupError, m6.send, CancelOrder("x")) and log6 == []
def failing(cmd):
    raise ValueError("handler failed")
m7 = Mediator()
m7.register(PayOrder, failing)
log7 = []
def watcher(cmd, next):
    log7.append("start")
    try:
        return next(cmd)
    finally:
        log7.append("end")
m7.add_behavior(watcher)
assert raises(ValueError, m7.send, PayOrder("x")) and log7 == ["start", "end"]
m8 = Mediator()
m8.register(PayOrder, lambda cmd: "ok")
def failing_behavior(cmd, next):
    raise RuntimeError("behavior failed")
m8.add_behavior(failing_behavior)
assert raises(RuntimeError, m8.send, PayOrder("x"))
a, b = Mediator(), Mediator()
a.register(PayOrder, lambda cmd: "a")
a.add_behavior(lambda cmd, next: "wrapped " + next(cmd))
assert raises(LookupError, b.send, PayOrder("x")) and a.send(PayOrder("x")) == "wrapped a"
b.register(PayOrder, lambda cmd: "b")
assert b.send(PayOrder("x")) == "b"
for bad in (5, "PayOrder", None, PayOrder("x"), [PayOrder]):
    assert raises(TypeError, Mediator().register, bad, lambda cmd: 1), bad
for bad in (None, 5, "f"):
    assert raises(TypeError, Mediator().register, PayOrder, bad) and raises(TypeError, Mediator().add_behavior, bad), bad''',
    solution=r'''class Mediator:
    def __init__(self):
        self._handlers = {}
        self._behaviors = []

    def register(self, command_type, handler):
        if not isinstance(command_type, type):
            raise TypeError("command_type must be a class")
        if not callable(handler):
            raise TypeError("handler must be callable")
        if command_type in self._handlers:
            raise ValueError("a handler is already registered for " + command_type.__name__)
        self._handlers[command_type] = handler

    def add_behavior(self, behavior):
        if not callable(behavior):
            raise TypeError("behavior must be callable")
        self._behaviors.append(behavior)

    def send(self, command):
        handler = self._handlers.get(type(command))
        if handler is None:
            raise LookupError("no handler for " + type(command).__name__)
        call = handler
        for behavior in reversed(self._behaviors):
            call = (lambda b, nxt: lambda cmd: b(cmd, nxt))(behavior, call)
        return call(command)''',
    explanation=r'''A command has one owner, so the mediator is a dict from the command's **exact** class to its handler, and the second registration is an error: two handlers for `PayOrder` would mean the order is paid twice, or by whichever registered first. That is the difference from the event bus of the previous problem, which exists to call many.

Behaviours are the pipeline of the lecture (logging, validation, a transaction around the handler). They are built by wrapping from the **inside out**: start with the handler and wrap it with the last behaviour added, then the one before, so the first one added ends up outermost. The helper lambda `(lambda b, nxt: ...)(behavior, call)` is the standard fix for Python's late-binding closures: without it every wrapper would point at the last behaviour of the loop. A missing handler fails with `LookupError` before any behaviour runs, because there is nothing for a behaviour to wrap.''',
    hints=[
        r'''Keep a dict from `type(command)` to the handler and look up with the exact class.''',
        r'''Build the chain by wrapping the handler with the behaviours from last to first.''',
        r'''Bind the loop variables with a helper function so each wrapper keeps its own behaviour.''',
    ],
),
]
